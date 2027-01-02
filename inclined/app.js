import * as THREE from './vendor/three.module.min.js';

/* ============================================================
   Наклонный подъёмник — живая 3D-аксонометрия
   Лестница, рельс, платформа и размеры строятся параметрически
   по длине рельса и пересобираются на лету.
   ============================================================ */

const viewer = document.getElementById('viewer');
const canvas = document.getElementById('scene');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) {
  viewer.innerHTML = '<div style="position:absolute;inset:0;display:grid;place-items:center;color:#8b877f;font-size:13px">WebGL недоступен</div>';
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0d0d0d, 34, 90);

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);

const hemi = new THREE.HemisphereLight(0xe8eefc, 0x1b1b18, 1.25);
const key = new THREE.DirectionalLight(0xfff1dc, 2.4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0006;
const rim = new THREE.DirectionalLight(0x9dc4ff, 1.15);
rim.position.set(9, 6, -12);
const glow = new THREE.PointLight(0xffe2bd, 55, 16, 2);
scene.add(hemi, key, rim, glow);
scene.add(key.target);

const grid = new THREE.GridHelper(70, 140, 0x1d1d1a, 0x151513);
grid.position.y = -0.03;
grid.material.transparent = true;
grid.material.opacity = 0.6;
scene.add(grid);

/* ---------------- материалы ---------------- */
const M = {
  step: new THREE.MeshStandardMaterial({ color: 0x4d535a, roughness: 0.86, metalness: 0.06 }),
  slab: new THREE.MeshStandardMaterial({ color: 0x33373b, roughness: 0.95 }),
  rail: new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.26, metalness: 0.95 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x8e9399, roughness: 0.38, metalness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.55, metalness: 0.35 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x2f7fd0, roughness: 0.4, metalness: 0.2, emissive: 0x0d2b4d, emissiveIntensity: 0.7 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9fc4e8, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.35 }),
};

const FINISH = {
  white: new THREE.MeshStandardMaterial({ color: 0xe9e7e1, roughness: 0.42, metalness: 0.08 }),
  graphite: new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.5, metalness: 0.25 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xbcc1c7, roughness: 0.22, metalness: 0.95 }),
};

const DIM_MAT = new THREE.LineBasicMaterial({ color: 0x6b6a62, transparent: true, opacity: 0.95 });

/* ---------------- геометрия лестницы ---------------- */
const ANG = Math.PI / 6; // 30°
const GOING = 0.28;
const RISER = GOING * Math.tan(ANG);
const STAIR_W = 1.3;
const RAIL_H = 1.0; // высота рельса над линией носов ступеней

const world = new THREE.Group();
scene.add(world);

const state = {
  type: 'straight',
  len: 12400,
  w: 900,
  d: 1000,
  fin: 'white',
  ups: true,
  fold: true,
  call: true,
  braille: false,
};

let run = 0;
let rise = 0;
let railA = new THREE.Vector3();
let railB = new THREE.Vector3();
let platform = null;
let platformBody = [];
let anchors = { len: new THREE.Vector3(), h: new THREE.Vector3(), ang: new THREE.Vector3() };
let center = new THREE.Vector3(0, 2, 0);
let radius = 8;
let fitHalfW = 8;
let fitHalfH = 6;

function clearWorld() {
  world.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
  });
  world.clear();
  platformBody = [];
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

function makeSignTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#2f7fd0';
  const r = 24, w = 256, h = 256, p = 10;
  x.beginPath();
  x.moveTo(p + r, p);
  x.arcTo(w - p, p, w - p, h - p, r);
  x.arcTo(w - p, h - p, p, h - p, r);
  x.arcTo(p, h - p, p, p, r);
  x.arcTo(p, p, w - p, p, r);
  x.closePath();
  x.fill();

  x.fillStyle = '#ffffff';
  x.strokeStyle = '#ffffff';
  x.lineCap = 'round';
  x.beginPath();
  x.arc(126, 70, 21, 0, Math.PI * 2);
  x.fill();
  x.lineWidth = 18;
  x.beginPath();
  x.moveTo(126, 100);
  x.lineTo(122, 152);
  x.stroke();
  x.beginPath();
  x.moveTo(124, 112);
  x.lineTo(166, 124);
  x.stroke();
  x.beginPath();
  x.moveTo(122, 152);
  x.lineTo(158, 156);
  x.lineTo(158, 196);
  x.stroke();
  x.lineWidth = 13;
  x.beginPath();
  x.arc(116, 172, 44, -0.55, Math.PI * 1.2);
  x.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const signTex = makeSignTexture();

/* ---------------- сборка сцены ---------------- */
function build() {
  clearWorld();

  const L = state.len / 1000;
  const n = Math.max(3, Math.round((L * Math.cos(ANG)) / GOING));
  run = n * GOING;
  rise = n * RISER;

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

  /* стена за лестницей */
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(run + 4.5, rise + 3.6), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 1, metalness: 0 }));
  wall.position.set(run / 2, rise / 2 + 0.6, -0.78);
  wall.receiveShadow = true;
  world.add(wall);

  /* площадки снизу и сверху */
  world.add(box(1.7, 0.16, STAIR_W + 0.4, M.slab, -0.85, -0.08, 0));
  world.add(box(1.9, 0.16, STAIR_W + 0.4, M.slab, run + 0.95, rise - 0.08, 0));

  /* косоур под ступенями */
  const stringerLen = Math.hypot(run, rise);
  const stringer = box(stringerLen, 0.22, 0.08, M.dark, run / 2, rise / 2 - 0.18, STAIR_W / 2 + 0.02);
  stringer.rotation.z = ANG;
  world.add(stringer);

  /* рельс: две направляющие + связи + кронштейны */
  const N = new THREE.Vector3(-Math.sin(ANG), Math.cos(ANG), 0);
  const U = new THREE.Vector3(Math.cos(ANG), Math.sin(ANG), 0);

  railA = new THREE.Vector3(0, 0, 0).addScaledVector(N, RAIL_H);
  railB = new THREE.Vector3(run, rise, 0).addScaledVector(N, RAIL_H);

  for (const z of [-0.075, 0.075]) {
    const a = railA.clone().setZ(z);
    const b = railB.clone().setZ(z);
    world.add(beam(a, b, 0.032, M.rail));
  }

  const ties = Math.max(2, Math.round(L / 0.62));
  for (let i = 0; i <= ties; i += 1) {
    const p = railA.clone().lerp(railB, i / ties);
    world.add(box(0.06, 0.06, 0.19, M.steel, p.x, p.y, 0));
  }

  const posts = Math.max(1, Math.round(L / 1.15));
  for (let i = 0; i <= posts; i += 1) {
    const s = (i / posts) * stringerLen;
    const railPoint = railA.clone().addScaledVector(U, s);
    const nosePoint = new THREE.Vector3(0, 0, 0).addScaledVector(U, s);
    nosePoint.y -= 0.02;
    world.add(beam(railPoint.clone().setZ(0.075), nosePoint.clone().setZ(0.075), 0.019, M.steel, 8));
  }

  /* платформа */
  platform = new THREE.Group();

  const deck = box(0.96, 0.055, 1.0, FINISH[state.fin], 0, 0, 0);
  platformBody.push(deck);
  platform.add(deck);

  const back = box(0.055, 1.02, 1.0, FINISH[state.fin], -0.48, 0.51, 0);
  platformBody.push(back);
  platform.add(back);

  const cap = box(0.09, 0.05, 1.04, M.steel, -0.48, 1.04, 0);
  platform.add(cap);

  /* поручень */
  const arm = box(0.78, 0.04, 0.045, M.steel, 0.08, 0.97, 0.49);
  platform.add(arm);
  platform.add(box(0.045, 0.97, 0.045, M.steel, 0.44, 0.485, 0.49));
  platform.add(box(0.045, 0.04, 0.045, M.steel, 0.44, 0.95, 0.2));

  /* знак доступности */
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.33), new THREE.MeshBasicMaterial({ map: signTex, transparent: true }));
  sign.position.set(-0.45, 0.6, 0);
  sign.rotation.y = Math.PI / 2;
  platform.add(sign);

  /* привод на рельсе */
  const drive = box(0.2, 0.2, 0.26, M.dark, -0.48, 0.95, 0);
  platform.add(drive);
  platform.add(box(0.1, 0.06, 0.3, M.blue, -0.48, 0.95, 0.0));

  /* ролики */
  for (const z of [-0.075, 0.075]) {
    for (const x of [-0.6, -0.36]) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.045, 16), M.dark);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(x, 0.95, z);
      platform.add(roller);
    }
  }

  world.add(platform);

  /* размерные линии */
  const segs = [];
  const push = (a, b) => segs.push(a.x, a.y, a.z, b.x, b.y, b.z);

  const dimOff = N.clone().multiplyScalar(0.62);
  const lA = railA.clone().add(dimOff);
  const lB = railB.clone().add(dimOff);
  push(lA, lB);
  push(lA.clone().addScaledVector(N, 0.16), lA.clone().addScaledVector(N, -0.16));
  push(lB.clone().addScaledVector(N, 0.16), lB.clone().addScaledVector(N, -0.16));

  const hx = run + 1.45;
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

  /* якоря подписей */
  anchors.len.copy(lA).lerp(lB, 0.5).addScaledVector(N, 0.22);
  anchors.h.set(hx + 0.35, rise / 2, 0);
  anchors.ang.set(Math.cos(ANG / 2) * (arcR + 0.42), Math.sin(ANG / 2) * (arcR + 0.42), 0);

  /* камера */
  center.set(run / 2 + 0.35, rise / 2 + 0.25, 0);
  fitHalfW = run / 2 + 1.55;
  fitHalfH = rise / 2 + 1.15;
  radius = Math.max(fitHalfW, fitHalfH);
  computeCorners();

  /* свет и тени под сцену */
  glow.position.set(run * 0.52, rise * 0.55 + 2.1, 1.7);
  glow.distance = Math.max(9, rise * 1.6);
  const dir = new THREE.Vector3(-0.45, 1.0, 0.75).normalize();
  key.position.copy(center).addScaledVector(dir, radius * 1.7);
  key.target.position.copy(center);
  key.target.updateMatrixWorld();
  const sc = key.shadow.camera;
  sc.left = -radius * 1.15;
  sc.right = radius * 1.15;
  sc.top = radius * 1.15;
  sc.bottom = -radius * 1.15;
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
let corners = [];
function computeCorners() {
  const min = new THREE.Vector3(-2.3, -0.35, -1.3);
  const max = new THREE.Vector3(run + 2.6, rise + 1.9, 1.3);
  corners = [];
  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) corners.push(new THREE.Vector3(x, y, z));
    }
  }
}
const camV = new THREE.Vector3();

const view = { yaw: 0.62, pitch: 0.34, zoom: 1 };
const target = { yaw: 0.62, pitch: 0.34, zoom: 1 };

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
  document.querySelectorAll('.vbtn').forEach((b) => b.classList.remove('on'));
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
  axo: { yaw: 0.62, pitch: 0.34, zoom: 1 },
  side: { yaw: 0.0, pitch: 0.07, zoom: 1.12 },
  top: { yaw: 0.0, pitch: 1.2, zoom: 1.05 },
};

document.querySelectorAll('.vbtn').forEach((b) => {
  b.addEventListener('click', () => {
    const p = PRESETS[b.dataset.view];
    target.yaw = p.yaw;
    target.pitch = p.pitch;
    target.zoom = p.zoom;
    document.querySelectorAll('.vbtn').forEach((x) => x.classList.toggle('on', x === b));
  });
});

/* ---------------- анимация платформы ---------------- */
let t = 0.42;
let dir = 1;
let dwell = 0.6;
const VIS_SPEED = 0.55;

function animatePlatform(dt) {
  if (!platform) return;
  const L = state.len / 1000;
  if (dwell > 0) {
    dwell -= dt;
  } else {
    t += (dir * VIS_SPEED * dt) / L;
    if (t >= 1) { t = 1; dir = -1; dwell = 1.5; }
    if (t <= 0) { t = 0; dir = 1; dwell = 1.5; }
  }
  platform.position.copy(railA).lerp(railB, t);
  platform.position.y -= 0.95;
}

/* ---------------- подписи ---------------- */
const v3 = new THREE.Vector3();

function placeLabel(el, point) {
  v3.copy(point).project(camera);
  const w = viewer.clientWidth;
  const h = viewer.clientHeight;
  const x = (v3.x * 0.5 + 0.5) * w;
  const y = (-v3.y * 0.5 + 0.5) * h;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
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
  straight: { rate: 320, tag: 'STRAIGHT RACK', name: { ru: 'прямая', en: 'straight' } },
  '2d': { rate: 343.2, tag: '2D RACK · TURN', name: { ru: 'с поворотом', en: 'with a turn' } },
  '3d': { rate: null, tag: '3D CURVED', name: { ru: 'изогнутая', en: 'curved' } },
};
const PLATFORM_PRICE = 3200;
const PACK = 200;
let LANG = 'ru';

function renderPrice() {
  const type = TYPES[state.type];
  document.getElementById('tagType').textContent = type.tag;
  document.getElementById('lenVal').textContent = fmt(state.len);
  document.getElementById('priceType').textContent = type.name[LANG];
  const el = document.getElementById('price');
  if (type.rate === null) {
    el.textContent = LANG === 'ru' ? 'по запросу' : 'on request';
    return;
  }
  let p = PLATFORM_PRICE + PACK + (type.rate * state.len) / 1000;
  if (state.ups) p += 597;
  if (state.braille) p += 90;
  if (state.w === 1100) p += 120;
  el.textContent = fmt(Math.round(p / 10) * 10);
}

function setFinish(fin) {
  state.fin = fin;
  platformBody.forEach((m) => { m.material = FINISH[fin]; });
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
    renderPrice();
  });
});

document.querySelectorAll('.sw').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.sw').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    setFinish(b.dataset.fin);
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
      ? '3D-сборка поворотной и изогнутой трассы — в работе. Показана прямая трасса.'
      : '3D assembly for turn and curved tracks is in progress. Straight track shown.');
    renderPrice();
  });
});

/* ---------------- локализация ---------------- */
const I18N = {
  ru: {
    cta: 'Получить расчёт', cat1: 'Дом и коттедж', cat1s: '2–6 остановок',
    cat2: 'Пассажирские лифты', cat2s: '630–1000 кг',
    cat3: 'Наклонные подъёмники', cat3s: 'платформы для МГН',
    title: 'Наклонный подъёмник', sub: 'Конфигуратор · живая 3D-аксонометрия',
    s1: 'Тип трассы', straight: 'Прямая', straights: 'одна лестница, без поворотов',
    twod: 'С поворотом', twods: 'две лестницы и площадка, 90–180°',
    threed: 'Изогнутая', threeds: 'винтовая или дугой, переменный радиус',
    s2: 'Длина рельса', lenL: 'По лестнице', s3: 'Платформа', s4: 'Отделка',
    white: 'Белый', graphite: 'Графит', steel: 'Нержавеющая сталь', s5: 'Опции',
    o1: 'UPS и защита от падения', o2: 'Складывание платформы', o3: 'Беспроводной вызов', o4: 'Кнопки Брайля',
    pk: 'Ориентировочно · EXW',
    pn: 'Предварительная оценка по КП завода UPSAFE от 23.12.2026. Доставка, таможня и монтаж считаются отдельно.',
    cta2: 'Запросить точный расчёт', f1: 'Живая 3D-модель', f2: 'наклонный подъёмник для МГН',
    f3: 'Uplift Systems · 02.01.2027', vaxo: 'Аксонометрия', vside: 'Сбоку', vtop: 'Сверху',
    rise: 'подъём', sec: 'с в пути', hint: 'Потяните, чтобы вращать · колесо — масштаб',
  },
  en: {
    cta: 'Get a price estimate', cat1: 'Home & cottage', cat1s: '2–6 stops',
    cat2: 'Passenger lifts', cat2s: '630–1000 kg',
    cat3: 'Inclined lifts', cat3s: 'platforms for disabled',
    title: 'Inclined platform lift', sub: 'Configurator · live 3D axonometric',
    s1: 'Track type', straight: 'Straight', straights: 'one flight, no turns',
    twod: 'With a turn', twods: 'two flights and a landing, 90–180°',
    threed: 'Curved', threeds: 'spiral or arc, variable radius',
    s2: 'Track length', lenL: 'Along the stairs', s3: 'Platform', s4: 'Finish',
    white: 'White', graphite: 'Graphite', steel: 'Stainless steel', s5: 'Options',
    o1: 'UPS & fall protection', o2: 'Folding platform', o3: 'Wireless call', o4: 'Braille buttons',
    pk: 'Indicative · EXW',
    pn: 'Preliminary estimate based on the UPSAFE quotation of 23 Dec 2026. Delivery, customs and installation are quoted separately.',
    cta2: 'Request an exact quote', f1: 'Live 3D model', f2: 'inclined platform lift for disabled',
    f3: 'Uplift Systems · 02 Jan 2027', vaxo: 'Axonometric', vside: 'Side', vtop: 'Top',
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
