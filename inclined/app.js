import * as THREE from './vendor/three.module.min.js';

/* ============================================================
   Наклонный подъёмник — живая 3D-модель
   Конструкция и параметры — по реальному изделию:
   антрацитовая (RAL 7016) платформа с откидным пандусом и
   шлагбаумом-поручнем, направляющая на стойках вдоль лестницы,
   шкаф управления, стойки вызова, поручень на стене.
   ============================================================ */

const viewer = document.getElementById('viewer');
const canvas = document.getElementById('scene');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) {
  viewer.insertAdjacentHTML('beforeend', '<div style="position:absolute;inset:0;display:grid;place-items:center;color:#555;font-size:13px">WebGL недоступен</div>');
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);

const hemi = new THREE.HemisphereLight(0xffffff, 0xcfcac2, 0.95);
const key = new THREE.DirectionalLight(0xfff3e2, 1.55);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0008;
const fill = new THREE.DirectionalLight(0xdce7ff, 0.45);
fill.position.set(8, 5, 6);
scene.add(hemi, key, fill);
scene.add(key.target);

/* ---------------- материалы ---------------- */
const M = {
  step: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0.0 }),
  slab: new THREE.MeshStandardMaterial({ color: 0xf1efea, roughness: 0.95 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xe3d7c2, roughness: 1 }),
  floor: new THREE.MeshStandardMaterial({ color: 0xf5f4f1, roughness: 1 }),
  body: new THREE.MeshStandardMaterial({ color: 0x484d52, roughness: 0.55, metalness: 0.25 }),
  bodyDark: new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.5, metalness: 0.3 }),
  rail: new THREE.MeshStandardMaterial({ color: 0x9ea4aa, roughness: 0.32, metalness: 0.85 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.28, metalness: 0.9 }),
  deck: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.75, metalness: 0.4 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.4 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x2f7fd0, roughness: 0.45 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1c1e20, roughness: 0.6 }),
};

const DIM_MAT = new THREE.LineBasicMaterial({ color: 0x8b8578, transparent: true, opacity: 0.95 });

/* ---------------- геометрия ---------------- */
const ANG = Math.PI / 6; // 30°
const GOING = 0.28;
const RISER = GOING * Math.tan(ANG);
const STAIR_W = 1.6;
const RAIL_H = 1.36;       // высота направляющей над линией носов ступеней (платформа идёт над ступенями)
const PLAT_Z = 0.3;       // платформа идёт по ступеням, ближе к правому краю

const world = new THREE.Group();
scene.add(world);

const state = { type: 'straight', len: 7200, w: 900, d: 1250, fin: 'anthracite', ups: true, fold: true, overload: false, braille: false };

let run = 0;
let rise = 0;
let railA = new THREE.Vector3();
let railB = new THREE.Vector3();
let railPath = null;
let railLength = 1;
let platform = null;
let anchors = { len: new THREE.Vector3(), h: new THREE.Vector3(), ang: new THREE.Vector3() };
let center = new THREE.Vector3(0, 2, 0);
let corners = [];
let radius = 8;

function clearWorld() {
  world.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  world.clear();
  platform = null;
}

function beam(a, b, r, mat, radial = 12) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r, r, len, radial);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  mesh.castShadow = true;
  return mesh;
}

function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function computeCorners() {
  const min = new THREE.Vector3(-2.6, -0.3, -1.3);
  const max = new THREE.Vector3(run + 2.8, rise + 2.1, 1.5);
  corners = [];
  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) corners.push(new THREE.Vector3(x, y, z));
    }
  }
}

/* ---------------- платформа ---------------- */
function buildPlatform() {
  const g = new THREE.Group();
  const bodyMat = state.fin === 'steel'
    ? M.steel
    : state.fin === 'grey'
      ? new THREE.MeshStandardMaterial({ color: 0x8b9096, roughness: 0.55, metalness: 0.3 })
      : M.body;

  /* настил */
  g.add(box(0.95, 0.06, 0.88, M.deck, 0, 0.03, 0));

  /* задняя панель с закруглённым верхом */
  g.add(box(0.07, 1.1, 0.88, bodyMat, -0.47, 0.58, 0));
  const topRound = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.88, 12), bodyMat);
  topRound.rotation.x = Math.PI / 2;
  topRound.position.set(-0.47, 1.13, 0);
  topRound.castShadow = true;
  g.add(topRound);

  /* пост управления на панели */
  g.add(box(0.06, 0.32, 0.24, M.bodyDark, -0.53, 0.86, 0.24));
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 14), M.steel);
  btn.rotation.z = Math.PI / 2;
  btn.position.set(-0.565, 0.92, 0.18);
  g.add(btn);
  const btn2 = btn.clone();
  btn2.position.set(-0.565, 0.84, 0.18);
  g.add(btn2);
  const stop = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.016, 16), M.red);
  stop.rotation.z = Math.PI / 2;
  stop.position.set(-0.565, 0.88, 0.32);
  g.add(stop);

  /* поручень-шлагбаум вокруг платформы */
  const hr = 0.95;
  g.add(beam(new THREE.Vector3(-0.44, hr, -0.44), new THREE.Vector3(0.44, hr, -0.44), 0.022, M.steel, 10));
  g.add(beam(new THREE.Vector3(0.44, hr, -0.44), new THREE.Vector3(0.44, hr, 0.44), 0.022, M.steel, 10));
  g.add(beam(new THREE.Vector3(0.44, hr, 0.44), new THREE.Vector3(-0.44, hr, 0.44), 0.022, M.steel, 10));
  g.add(beam(new THREE.Vector3(0.44, 0.05, -0.44), new THREE.Vector3(0.44, hr, -0.44), 0.018, M.steel, 8));
  g.add(beam(new THREE.Vector3(0.44, 0.05, 0.44), new THREE.Vector3(0.44, hr, 0.44), 0.018, M.steel, 8));

  /* откидной пандус спереди */
  const ramp = box(0.62, 0.03, 0.84, M.deck, 0.72, -0.16, 0);
  ramp.rotation.z = -0.62;
  g.add(ramp);
  g.userData.ramp = ramp;

  /* привод на направляющей */
  g.add(box(0.16, 0.2, 0.26, M.bodyDark, -0.47, 1.02, 0));
  g.add(box(0.12, 0.06, 0.3, M.steel, -0.47, 1.14, 0));

  /* ролики */
  for (const z of [-0.055, 0.055]) {
    for (const x of [-0.58, -0.36]) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 14), M.dark);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(x, 1.06, z);
      g.add(roller);
    }
  }
  return g;
}

/* ---------------- сборка сцены ---------------- */
function build() {
  clearWorld();

  const L = state.len / 1000;
  const n = Math.max(3, Math.round((L * Math.cos(ANG)) / GOING));
  run = n * GOING;
  rise = n * RISER;

  /* пол */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(run + 16, 16), M.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(run / 2, -0.14, 0);
  floor.receiveShadow = true;
  world.add(floor);

  /* стена */
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(run + 6, rise + 3.2), M.wall);
  wall.position.set(run / 2, (rise + 3.2) / 2 - 0.15, -0.86);
  wall.receiveShadow = true;
  world.add(wall);

  /* ступени */
  const stepGeo = new THREE.BoxGeometry(GOING, RISER, STAIR_W);
  const steps = new THREE.InstancedMesh(stepGeo, M.step, n);
  steps.castShadow = true;
  steps.receiveShadow = true;
  const mat4 = new THREE.Matrix4();
  for (let i = 0; i < n; i += 1) {
    mat4.makeTranslation((i + 0.5) * GOING, (i + 0.5) * RISER, 0);
    steps.setMatrixAt(i, mat4);
  }
  steps.instanceMatrix.needsUpdate = true;
  world.add(steps);

  /* площадки */
  world.add(box(1.8, 0.14, STAIR_W + 0.5, M.slab, -0.9, -0.07, 0));
  world.add(box(2.0, 0.14, STAIR_W + 0.5, M.slab, run + 1.0, rise - 0.07, 0));

  const U = new THREE.Vector3(Math.cos(ANG), Math.sin(ANG), 0);
  const N = new THREE.Vector3(-Math.sin(ANG), Math.cos(ANG), 0);
  const stringerLen = Math.hypot(run, rise);

  /* поручень на стене (слева) */
  const hz = -STAIR_W / 2 + 0.09;
  const handA = new THREE.Vector3(0, 0, hz).addScaledVector(N, 0.92);
  const handB = new THREE.Vector3(run, rise, hz).addScaledVector(N, 0.92);
  world.add(beam(handA, handB, 0.024, M.steel, 10));
  world.add(beam(new THREE.Vector3(-1.3, 0.92, hz), handA.clone().setY(0.92), 0.024, M.steel, 10));
  const hposts = Math.max(2, Math.round(L / 1.1));
  for (let i = 0; i <= hposts; i += 1) {
    const s = (i / hposts) * stringerLen;
    const top = handA.clone().addScaledVector(U, s);
    const bot = new THREE.Vector3(0, 0, hz).addScaledVector(U, s);
    bot.y -= 0.02;
    world.add(beam(bot, top, 0.018, M.steel, 8));
  }

  /* направляющая: горизонтальный заход внизу, подъём вдоль лестницы, горизонтальный выход наверху */
  const tanA = Math.tan(ANG);
  const yRailLow = 0.94;             // высота рельса, когда настил на уровне пола
  const K = 1.48;                    // высота рельса над носками на подъёме
  const x1 = (yRailLow - K) / tanA;  // нижний излом
  const x2 = run + x1;               // верхний излом
  const yTopRail = rise + yRailLow;

  const P0 = new THREE.Vector3(-1.75, yRailLow, 0);
  const P1 = new THREE.Vector3(x1, yRailLow, 0);
  const P2 = new THREE.Vector3(x2, yTopRail, 0);
  const P3 = new THREE.Vector3(run + 1.7, yTopRail, 0);

  const d1 = new THREE.Vector3(1, 0, 0);
  const d2 = new THREE.Vector3(Math.cos(ANG), Math.sin(ANG), 0);
  const rr = 0.22;

  railPath = new THREE.CurvePath();
  railPath.add(new THREE.LineCurve3(P0, P1.clone().addScaledVector(d1, -rr)));
  railPath.add(new THREE.QuadraticBezierCurve3(P1.clone().addScaledVector(d1, -rr), P1.clone(), P1.clone().addScaledVector(d2, rr)));
  railPath.add(new THREE.LineCurve3(P1.clone().addScaledVector(d2, rr), P2.clone().addScaledVector(d2, -rr)));
  railPath.add(new THREE.QuadraticBezierCurve3(P2.clone().addScaledVector(d2, -rr), P2.clone(), P2.clone().addScaledVector(d1, rr)));
  railPath.add(new THREE.LineCurve3(P2.clone().addScaledVector(d1, rr), P3));
  railLength = railPath.getLength();

  railA = new THREE.Vector3(0, K, 0);
  railB = new THREE.Vector3(run, rise + K, 0);

  for (const dz of [-0.055, 0.055]) {
    const tube = new THREE.Mesh(new THREE.TubeGeometry(railPath, 160, 0.026, 10, false), M.rail);
    tube.position.z = PLAT_Z + dz;
    tube.castShadow = true;
    world.add(tube);
  }

  const postZ = PLAT_Z - 0.62;
  const groundAt = (x) => (x < 0 ? 0 : x > run ? rise : x * tanA);
  const postCount = Math.max(2, Math.round(railLength / 1.15));
  for (let i = 0; i <= postCount; i += 1) {
    const pt = railPath.getPointAt(i / postCount);
    const gy = groundAt(pt.x) - 0.02;
    world.add(beam(new THREE.Vector3(pt.x, pt.y, postZ), new THREE.Vector3(pt.x, gy, postZ), 0.024, M.rail, 10));
    world.add(beam(new THREE.Vector3(pt.x, pt.y, postZ), new THREE.Vector3(pt.x, pt.y, PLAT_Z - 0.05), 0.022, M.rail, 8));
  }

  /* платформа */
  platform = buildPlatform();
  const pStart = railPath.getPointAt(0.42);
  platform.position.set(pStart.x, pStart.y - 1.0, PLAT_Z);
  world.add(platform);

  /* шкаф управления */
  const cab = new THREE.Group();
  cab.add(box(0.44, 0.62, 0.28, M.body, 0, 0.62, 0));
  cab.add(box(0.06, 0.34, 0.06, M.bodyDark, -0.16, 0.17, 0));
  cab.add(box(0.06, 0.34, 0.06, M.bodyDark, 0.16, 0.17, 0));
  cab.position.set(-1.15, -0.12, 1.25);
  world.add(cab);

  /* стойки вызова */
  const callPost = (x, y, z) => {
    const p = new THREE.Group();
    p.add(box(0.07, 1.05, 0.07, M.body, 0, 0.525, 0));
    p.add(box(0.1, 0.18, 0.09, M.bodyDark, 0, 1.06, 0));
    p.add(box(0.05, 0.05, 0.02, M.blue, 0, 1.06, 0.05));
    p.position.set(x, y, z);
    return p;
  };
  world.add(callPost(-1.05, 0, 1.05));
  world.add(callPost(run + 1.25, rise, 1.05));

  /* размерные линии */
  const segs = [];
  const push = (a, b) => segs.push(a.x, a.y, a.z, b.x, b.y, b.z);

  const dimOff = N.clone().multiplyScalar(0.62);
  const lA = railA.clone().add(dimOff);
  const lB = railB.clone().add(dimOff);
  push(lA, lB);
  push(lA.clone().addScaledVector(N, 0.16), lA.clone().addScaledVector(N, -0.16));
  push(lB.clone().addScaledVector(N, 0.16), lB.clone().addScaledVector(N, -0.16));

  const hx = run + 1.75;
  push(new THREE.Vector3(hx, 0, 0), new THREE.Vector3(hx, rise, 0));
  push(new THREE.Vector3(hx - 0.16, 0, 0), new THREE.Vector3(hx + 0.16, 0, 0));
  push(new THREE.Vector3(hx - 0.16, rise, 0), new THREE.Vector3(hx + 0.16, rise, 0));

  const arcR = 1.45;
  const arcSeg = 18;
  for (let i = 0; i < arcSeg; i += 1) {
    const a1 = (i / arcSeg) * ANG;
    const a2 = ((i + 1) / arcSeg) * ANG;
    push(new THREE.Vector3(Math.cos(a1) * arcR, Math.sin(a1) * arcR, 0), new THREE.Vector3(Math.cos(a2) * arcR, Math.sin(a2) * arcR, 0));
  }
  push(new THREE.Vector3(arcR, 0, 0), new THREE.Vector3(arcR + 1.0, 0, 0));

  const dimGeo = new THREE.BufferGeometry();
  dimGeo.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
  world.add(new THREE.LineSegments(dimGeo, DIM_MAT));

  anchors.len.copy(lA).lerp(lB, 0.5).addScaledVector(N, 0.24);
  anchors.h.set(hx + 0.35, rise / 2, 0);
  anchors.ang.set(Math.cos(ANG / 2) * (arcR + 0.45), Math.sin(ANG / 2) * (arcR + 0.45), 0);

  center.set(run / 2 + 0.3, rise / 2 + 0.35, 0);
  radius = Math.hypot(run, rise) / 2 + 2;
  computeCorners();

  /* свет */
  const dir = new THREE.Vector3(-0.5, 1.0, 0.85).normalize();
  key.position.copy(center).addScaledVector(dir, radius * 1.6);
  key.target.position.copy(center);
  key.target.updateMatrixWorld();
  const sc = key.shadow.camera;
  sc.left = -radius * 1.2;
  sc.right = radius * 1.2;
  sc.top = radius * 1.2;
  sc.bottom = -radius * 1.2;
  sc.near = 0.5;
  sc.far = radius * 4;
  sc.updateProjectionMatrix();

  updateHud();
  updateCamera(0);
}

function updateHud() {
  const L = state.len;
  const steps = Math.max(3, Math.round(((L / 1000) * Math.cos(ANG)) / GOING));
  const riseMm = Math.round(steps * RISER * 1000);
  const sec = Math.round(L / 1000 / 0.15);

  document.getElementById('chipLen').textContent = fmt(L);
  document.getElementById('chipRise').textContent = fmt(riseMm);
  document.getElementById('chipTime').textContent = fmt(sec);
  document.getElementById('labLen').innerHTML = `L <b>${fmt(L)}</b> mm`;
  document.getElementById('labH').innerHTML = `H <b>${fmt(riseMm)}</b> mm`;
  document.getElementById('labAng').innerHTML = `<b>30°</b>`;
}

/* ---------------- камера ---------------- */
const view = { yaw: -0.72, pitch: 0.33, zoom: 1 };
const target = { yaw: -0.72, pitch: 0.33, zoom: 1 };
const camV = new THREE.Vector3();

function updateCamera(dt) {
  const k = dt > 0 ? 1 - Math.exp(-dt * 7) : 1;
  view.yaw += (target.yaw - view.yaw) * k;
  view.pitch += (target.pitch - view.pitch) * k;
  view.zoom += (target.zoom - view.zoom) * k;

  const w = viewer.clientWidth;
  const h = viewer.clientHeight;
  const aspect = w / Math.max(1, h);

  const d = 60;
  camera.position.set(
    center.x + Math.sin(view.yaw) * Math.cos(view.pitch) * d,
    center.y + Math.sin(view.pitch) * d,
    center.z + Math.cos(view.yaw) * Math.cos(view.pitch) * d,
  );
  camera.lookAt(center);
  camera.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const c of corners) {
    camV.copy(c).applyMatrix4(camera.matrixWorldInverse);
    minX = Math.min(minX, camV.x); maxX = Math.max(maxX, camV.x);
    minY = Math.min(minY, camV.y); maxY = Math.max(maxY, camV.y);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const halfW = ((maxX - minX) / 2) * 1.07 + 0.35;
  const halfH0 = ((maxY - minY) / 2) * 1.07 + 0.35;
  const hh = Math.max(halfH0, halfW / aspect) / view.zoom;

  camera.left = cx - hh * aspect;
  camera.right = cx + hh * aspect;
  camera.top = cy + hh;
  camera.bottom = cy - hh;
  camera.updateProjectionMatrix();
}

function resize() {
  const w = viewer.clientWidth;
  const h = viewer.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  updateCamera(0);
}

/* ---------------- управление ---------------- */
let dragging = false;
let lastX = 0;
let lastY = 0;

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
  document.querySelectorAll('.vbtn[data-view]').forEach((b) => b.classList.remove('on'));
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  target.yaw -= dx * 0.006;
  target.pitch = Math.min(1.25, Math.max(0.03, target.pitch + dy * 0.005));
});
canvas.addEventListener('pointerup', (e) => {
  dragging = false;
  try { canvas.releasePointerCapture(e.pointerId); } catch { /* noop */ }
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  target.zoom = Math.min(2.6, Math.max(0.72, target.zoom * (1 - e.deltaY * 0.0012)));
}, { passive: false });

const PRESETS = {
  axo: { yaw: -0.72, pitch: 0.33, zoom: 1 },
  side: { yaw: 0.0, pitch: 0.07, zoom: 1.12 },
  top: { yaw: 0.0, pitch: 1.2, zoom: 1.05 },
};

document.querySelectorAll('.vbtn[data-view]').forEach((b) => {
  b.addEventListener('click', () => {
    const p = PRESETS[b.dataset.view];
    target.yaw = p.yaw;
    target.pitch = p.pitch;
    target.zoom = p.zoom;
    document.querySelectorAll('.vbtn[data-view]').forEach((x) => x.classList.toggle('on', x === b));
  });
});

/* ---------------- анимация платформы ---------------- */
let t = 0.4;
let dir = 1;
let dwell = 0.6;
let rampFold = 0;
const VIS_SPEED = 0.5;

function animatePlatform(dt) {
  if (!platform) return;
  const L = state.len / 1000;
  if (dwell > 0) {
    dwell -= dt;
  } else {
    t += (dir * VIS_SPEED * dt) / railLength;
    if (t >= 1) { t = 1; dir = -1; dwell = 1.6; }
    if (t <= 0) { t = 0; dir = 1; dwell = 1.6; }
  }
  if (railPath) {
    const pt = railPath.getPointAt(t);
    platform.position.set(pt.x, pt.y - 1.0, PLAT_Z);
  }

  // пандус поднимается, пока платформа в движении
  const ramp = platform.userData.ramp;
  if (ramp) {
    const wantFold = t > 0.03 && t < 0.97 ? 1 : 0;
    rampFold += (wantFold - rampFold) * Math.min(1, dt * 4);
    ramp.rotation.z = -0.62 - rampFold * 0.9;
  }
}

/* ---------------- подписи ---------------- */
const v3 = new THREE.Vector3();

function placeLabel(el, point) {
  v3.copy(point).project(camera);
  const w = viewer.clientWidth;
  const h = viewer.clientHeight;
  el.style.left = `${(v3.x * 0.5 + 0.5) * w}px`;
  el.style.top = `${(-v3.y * 0.5 + 0.5) * h}px`;
}

/* ---------------- цикл ---------------- */
const clock = new THREE.Clock();

function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  animatePlatform(dt);
  updateCamera(dt);
  placeLabel(document.getElementById('labLen'), anchors.len);
  placeLabel(document.getElementById('labH'), anchors.h);
  placeLabel(document.getElementById('labAng'), anchors.ang);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ---------------- интерфейс ---------------- */
function fmt(n) {
  return Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ');
}

const TYPES = {
  straight: { base: 440000, tag: 'ДС-02 · STRAIGHT', name: { ru: 'прямая', en: 'straight' } },
  '2d': { base: 850000, tag: 'ДС-03 · MULTI-FLIGHT', name: { ru: 'многомаршевая', en: 'multi-flight' } },
  '3d': { base: 850000, tag: 'ДС-04 · CURVED', name: { ru: 'с поворотами', en: 'curved' } },
};
let LANG = 'ru';

function renderPrice() {
  const type = TYPES[state.type];
  document.getElementById('tagType').textContent = type.tag;
  document.getElementById('lenVal').textContent = fmt(state.len);
  document.getElementById('priceType').textContent = type.name[LANG];

  let p = type.base;
  if (state.ups) p += 60000;
  if (state.fold) p += 40000;
  if (state.overload) p += 27000;
  if (state.braille) p += 12000;
  document.getElementById('price').textContent = fmt(p);
}

document.getElementById('len').addEventListener('input', (e) => {
  state.len = +e.target.value;
  build();
  renderPrice();
});

document.querySelectorAll('.chip[data-w]').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.chip[data-w]').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    state.w = +b.dataset.w;
    state.d = +b.dataset.d;
  });
});

document.querySelectorAll('.sw').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.sw').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    state.fin = b.dataset.fin;
    build();
  });
});

document.querySelectorAll('.opt').forEach((b) => {
  b.addEventListener('click', () => {
    b.classList.toggle('on');
    state[b.dataset.opt] = b.classList.contains('on');
    renderPrice();
  });
});

['straight', '2d', '3d'].forEach((k) => {
  const btn = document.getElementById(`t-${k}`);
  btn.addEventListener('click', () => {
    ['straight', '2d', '3d'].forEach((x) => document.getElementById(`t-${x}`).classList.toggle('on', x === k));
    state.type = k;
    const note = document.getElementById('vnote');
    note.classList.toggle('on', k !== 'straight');
    note.textContent = k === 'straight' ? '' : (LANG === 'ru'
      ? 'На схеме показана прямая трасса ДС-02. Многомаршевые и поворотные трассы ДС-03 / ДС-04 собираются по обмерам — см. фото.'
      : 'The diagram shows the straight DS-02 track. Multi-flight and curved DS-03 / DS-04 tracks are engineered to survey — see photos.');
    renderPrice();
  });
});

/* ---------------- фото-галерея ---------------- */
const gallery = document.getElementById('gallery');
const photoBtn = document.getElementById('btn-photo');
photoBtn.addEventListener('click', () => {
  gallery.classList.add('on');
  photoBtn.classList.add('on');
});
gallery.addEventListener('click', (e) => {
  if (e.target === gallery || (e.target.dataset && e.target.dataset.close)) {
    gallery.classList.remove('on');
    photoBtn.classList.remove('on');
  }
});

/* ---------------- технические данные в кластере ---------------- */
const SPECS = {
  ds02: [
    ['Грузоподъёмность', 'до 350 кг'],
    ['Скорость', '0,15 м/с'],
    ['Угол наклона', 'до 46°'],
    ['Длина трассы', 'не ограничена'],
    ['Платформа', '900–1250 × 700–900 мм'],
    ['Питание', '220 В · 1,5 кВт'],
    ['Исполнение', 'RAL 7016 антрацит'],
  ],
  ds03: [
    ['Грузоподъёмность', 'до 350 кг'],
    ['Скорость', '0,15 м/с'],
    ['Угол наклона', 'до 60°'],
    ['Высота подъёма', 'до 10 м'],
    ['Длина трассы', 'до 100 м'],
    ['Платформа', '900–1250 × 700–900 мм'],
    ['Питание', '220 В · 1,5–2,2 кВт'],
  ],
  ds04: [
    ['Грузоподъёмность', 'до 350 кг'],
    ['Скорость', '0,15 м/с'],
    ['Угол наклона', 'до 60°'],
    ['Высота подъёма', 'до 3 этажей'],
    ['Длина трассы', 'до 30 м'],
    ['Повороты', '90° — до 8 · 180° — до 4'],
    ['Платформа', '900–1250 × 700–900 мм'],
  ],
};
const SPEC_NOTES = {
  ds02: 'Один марш без поворотов и промежуточных площадок.',
  ds03: 'Прямые лестницы с одним или несколькими маршами и площадками.',
  ds04: 'Поворотные и криволинейные трассы, включая винтовые лестницы.',
};

function renderSpec(model) {
  const list = document.getElementById('specList');
  list.innerHTML = SPECS[model].map(([k, v]) => `<div class="spec-row"><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  document.getElementById('specNote').textContent = SPEC_NOTES[model];
  document.querySelectorAll('#specSeg button').forEach((b) => b.classList.toggle('on', b.dataset.model === model));
  document.querySelectorAll('#gallery figure').forEach((f) => f.classList.toggle('active', f.dataset.model === model));
}

document.querySelectorAll('#specSeg button').forEach((b) => {
  b.addEventListener('click', () => renderSpec(b.dataset.model));
});
renderSpec('ds02');

/* ---------------- локализация ---------------- */
const I18N = {
  ru: {
    cta: 'Получить расчёт', cat1: 'Дом и коттедж', cat1s: '2–6 остановок',
    cat2: 'Пассажирские лифты', cat2s: '630–1000 кг',
    cat3: 'Наклонные подъёмники', cat3s: 'платформы для МГН',
    title: 'Наклонный подъёмник', sub: 'Конфигуратор · 3D-модель по реальному изделию',
    s1: 'Тип трассы', straight: 'Прямая', straights: 'ДС-02 · угол до 46°, длина не ограничена',
    twod: 'Многомаршевая', twods: 'ДС-03 · марши с площадками, до 60°',
    threed: 'С поворотами', threeds: 'ДС-04 · криволинейная, до 3 этажей',
    s2: 'Длина рельса', lenL: 'По лестнице', s3: 'Платформа', s4: 'Отделка',
    anthracite: 'Антрацит RAL 7016', grey: 'Серый', steel: 'Нержавеющая сталь', s5: 'Опции',
    o1: 'ИБП, аварийный спуск', o2: 'Автоскладывание платформы', o3: 'Датчик перегрузки', o4: 'Кнопки Брайля',
    pk: 'Ориентировочно · от', pn: 'Базовая цена производителя (ДС-02 / ДС-03 / ДС-04). Зависит от длины трассы, опций и монтажа.',
    cta2: 'Запросить точный расчёт', f1: '3D-модель по реальному изделию', f2: 'наклонный подъёмник для МГН',
    f3: 'Uplift Systems · 02.01.2027', vaxo: 'Аксонометрия', vside: 'Сбоку', vtop: 'Сверху', vphoto: 'Фото',
    rise: 'подъём', sec: 'с в пути', hint: 'Потяните, чтобы вращать · колесо — масштаб',
  },
  en: {
    cta: 'Get a price estimate', cat1: 'Home & cottage', cat1s: '2–6 stops',
    cat2: 'Passenger lifts', cat2s: '630–1000 kg',
    cat3: 'Inclined lifts', cat3s: 'platforms for disabled',
    title: 'Inclined platform lift', sub: 'Configurator · 3D model of the real product',
    s1: 'Track type', straight: 'Straight', straights: 'DS-02 · up to 46°, unlimited length',
    twod: 'Multi-flight', twods: 'DS-03 · flights with landings, up to 60°',
    threed: 'Curved', threeds: 'DS-04 · curved, up to 3 floors',
    s2: 'Track length', lenL: 'Along the stairs', s3: 'Platform', s4: 'Finish',
    anthracite: 'Anthracite RAL 7016', grey: 'Grey', steel: 'Stainless steel', s5: 'Options',
    o1: 'UPS, emergency lowering', o2: 'Auto-folding platform', o3: 'Overload sensor', o4: 'Braille buttons',
    pk: 'Indicative · from', pn: 'Manufacturer base price (DS-02 / DS-03 / DS-04). Depends on track length, options and installation.',
    cta2: 'Request an exact quote', f1: '3D model of the real product', f2: 'inclined platform lift for disabled',
    f3: 'Uplift Systems · 02 Jan 2027', vaxo: 'Axonometric', vside: 'Side', vtop: 'Top', vphoto: 'Photos',
    rise: 'rise', sec: 'travel time', hint: 'Drag to rotate · scroll to zoom',
  },
};

function setLang(l) {
  LANG = l;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.dataset.i18n;
    if (I18N[l][k]) el.textContent = I18N[l][k];
  });
  document.getElementById(`btn-${l}`).classList.add('on');
  document.getElementById(`btn-${l === 'ru' ? 'en' : 'ru'}`).classList.remove('on');
  renderPrice();
}

document.getElementById('btn-ru').addEventListener('click', () => setLang('ru'));
document.getElementById('btn-en').addEventListener('click', () => setLang('en'));

/* ---------------- старт ---------------- */
new ResizeObserver(resize).observe(viewer);
window.addEventListener('resize', resize);

build();
resize();
renderPrice();
requestAnimationFrame(frame);
