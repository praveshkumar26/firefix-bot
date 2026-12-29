import * as T from 'three';
import { Simulation } from './engine.mjs';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const scene = new T.Scene();
scene.background = new T.Color(0x11191d);
const camera = new T.OrthographicCamera(-100, 100, 100, -100, 1, 1350);
const renderer = new T.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.42;
stage.prepend(renderer.domElement);

scene.add(new T.HemisphereLight(0xe2f3ff, 0x556771, 2.0));
const keyLight = new T.DirectionalLight(0xffead9, 2.1);
keyLight.position.set(-90, 170, 65);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
Object.assign(keyLight.shadow.camera, { left: -148, right: 148, top: 145, bottom: -145, near: 2, far: 425 });
keyLight.shadow.normalBias = 0.65;
scene.add(keyLight);

const material = (color, options = {}) => new T.MeshStandardMaterial({ color, roughness: 0.72, ...options });
const mat = {
  shell: material(0x3c9d90, { metalness: 0.25 }), rim: material(0xabc7ba, { metalness: 0.45 }),
  tire: material(0x161b20), tread: material(0x283237), hub: material(0xdae4dd, { metalness: 0.5 }),
  board: material(0x2392b7), chip: material(0x212331), metal: material(0xbdcbd6, { metalness: 0.58 }),
  driver: material(0x914552), motor: material(0xc1a85a), battery: material(0x202e3e),
  white: material(0xd9e3e5), dark: material(0x18212a), wire: material(0xe06547),
  floor: material(0x29373b), rail: material(0x3a4a4d), railTop: material(0x567371),
  bollard: material(0x82562f), bollardStripe: material(0xe7b96d),
  base: material(0x4b5056), tin: material(0x9d8f7e, { metalness: 0.48 }),
};

function mesh(parent, geometry, surface, x, y, z, shadows = true) {
  const part = new T.Mesh(geometry, surface);
  part.position.set(x, y, z);
  part.castShadow = shadows;
  part.receiveShadow = shadows;
  parent.add(part);
  return part;
}

const box = (parent, w, h, d, surface, x, y, z, shadows) =>
  mesh(parent, new T.BoxGeometry(w, h, d), surface, x, y, z, shadows);
const cylinder = (parent, radius, length, surface, x, y, z, sides = 24) =>
  mesh(parent, new T.CylinderGeometry(radius, radius, length, sides), surface, x, y, z);

const arena = new T.Group();
scene.add(arena);
const w = Simulation.width;
const d = Simulation.depth;
box(arena, w + 18, 4, d + 18, mat.dark, 0, -3.15, 0);
box(arena, w, 1.3, d, mat.floor, 0, -0.7, 0);

const grid = [];
for (let x = -120; x <= 120; x += 10) grid.push(x, 0.08, -d / 2, x, 0.08, d / 2);
for (let z = -100; z <= 100; z += 10) grid.push(-w / 2, 0.08, z, w / 2, 0.08, z);
const gridGeometry = new T.BufferGeometry();
gridGeometry.setAttribute('position', new T.Float32BufferAttribute(grid, 3));
arena.add(new T.LineSegments(gridGeometry, new T.LineBasicMaterial({ color: 0x6a8589, transparent: true, opacity: 0.24 })));

for (const sign of [-1, 1]) {
  box(arena, w + 4, 9, 2.8, mat.rail, 0, 4.5, sign * (d / 2 + 1.4));
  box(arena, 2.8, 9, d, mat.rail, sign * (w / 2 + 1.4), 4.5, 0);
  for (const side of [-1, 1]) {
    box(arena, 11, 0.55, 2.5, mat.railTop, side * (w / 2 - 5.7), 9.2, sign * (d / 2 + 1.4));
    box(arena, 2.5, 0.55, 11, mat.railTop, side * (w / 2 + 1.4), 9.2, sign * (d / 2 - 5.7));
  }
}
for (const { x, z, radius } of Simulation.obstacleLayout) {
  cylinder(arena, radius, 10, mat.bollard, x, 5, z, 24);
  cylinder(arena, radius, 1.5, mat.bollardStripe, x, 7, z, 24);
}

const origin = mesh(arena, new T.RingGeometry(9.6, 10, 48), new T.MeshBasicMaterial({ color: 0x719b9a, side: T.DoubleSide, transparent: true, opacity: 0.55 }), 0, 0.12, 0, false);
origin.rotation.x = -Math.PI / 2;

const robot = new T.Group();
scene.add(robot);
const wheels = [];
for (const x of [9.3, -9.3]) {
  const wheel = new T.Group();
  wheel.position.set(x, 4.05, -3.9);
  robot.add(wheel);
  wheels.push(wheel);
  cylinder(wheel, 4, 2.9, mat.tire, 0, 0, 0).rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    cylinder(wheel, 2.65, 0.18, mat.rim, side * 1.49, 0, 0).rotation.z = Math.PI / 2;
    cylinder(wheel, 1.25, 0.32, mat.hub, side * 1.65, 0, 0, 12).rotation.z = Math.PI / 2;
  }
  for (let index = 0; index < 14; index++) {
    const theta = index / 14 * Math.PI * 2;
    box(wheel, 2.92, 0.31, 0.72, mat.tread, 0, Math.cos(theta) * 3.98, Math.sin(theta) * 3.98).rotation.x = theta;
  }
  box(robot, 4.6, 2.8, 3.3, mat.motor, x * 0.61, 4.4, -3.9);
}

box(robot, 15.2, 1.1, 21.2, mat.shell, 0, 5.1, 0);
box(robot, 13.5, 0.45, 19.6, mat.rim, 0, 5.88, 0);
box(robot, 13, 0.45, 1.25, mat.dark, 0, 5.85, 10.6);
const caster = new T.Group();
caster.position.set(0, 1.95, 7.8);
robot.add(caster);
box(caster, 3.15, 1.4, 3.2, mat.metal, 0, 1.7, 0);
cylinder(caster, 1.85, 1.3, mat.tire, 0, 0, 0).rotation.z = Math.PI / 2;
cylinder(caster, 0.8, 1.45, mat.hub, 0, 0, 0).rotation.z = Math.PI / 2;

box(robot, 12.5, 3.1, 6.1, mat.battery, 0, 7.6, -6.15);
box(robot, 1.55, 3.2, 6.2, mat.tread, 0, 7.7, -6.15);
box(robot, 6.1, 0.45, 7.8, mat.board, 3.75, 6.45, 1.75);
box(robot, 2.3, 0.65, 3.2, mat.chip, 3.9, 6.95, 1.1);
box(robot, 1.75, 1.1, 1.55, mat.metal, 5.25, 7, -1.9);
for (const x of [1.25, 6.2]) box(robot, 0.42, 0.67, 5.75, mat.dark, x, 6.95, 1.9);
box(robot, 4, 0.45, 4.4, mat.driver, -4.7, 6.42, 0.3);
for (const x of [-5.5, -4.9, -4.3, -3.7]) box(robot, 0.22, 0.85, 2.35, mat.metal, x, 7.0, 0.2);
box(robot, 2.35, 0.47, 3.2, mat.board, -5.2, 6.55, 4.2);
cylinder(robot, 0.68, 0.68, mat.metal, -5.15, 7.0, 4.2, 12);
for (const [x, hue] of [[4.7, mat.wire], [-3.4, mat.motor]]) {
  const path = new T.CatmullRomCurve3([new T.Vector3(x, 8.6, -6.2), new T.Vector3(x + 0.35, 8.2, -3.4), new T.Vector3(x + 0.3, 6.95, -0.8)]);
  mesh(robot, new T.TubeGeometry(path, 12, 0.12, 6, false), hue, 0, 0, 0);
}

const irHeads = [];
for (const x of [5.3, 0, -5.3]) {
  const sensor = new T.Group();
  sensor.position.set(x, 6.15, 10.9);
  sensor.rotation.y = x * -0.065;
  robot.add(sensor);
  box(sensor, 1.85, 1.35, 1.0, mat.board, 0, 0, 0);
  const lens = material(0x29363e, { emissive: 0xf88039, emissiveIntensity: 0 });
  cylinder(sensor, 0.4, 0.55, lens, 0, 0.17, 0.6, 12).rotation.x = Math.PI / 2;
  irHeads.push(lens);
}
box(robot, 5.1, 2.05, 0.45, mat.board, 0, 8.03, 9.0);
for (const x of [-1.29, 1.29]) {
  cylinder(robot, 0.85, 0.75, mat.metal, x, 8.05, 9.5).rotation.x = Math.PI / 2;
  cylinder(robot, 0.56, 0.06, mat.dark, x, 8.05, 9.89).rotation.x = Math.PI / 2;
}

const fan = new T.Group();
fan.position.set(0, 11.5, 2.5);
robot.add(fan);
for (const x of [-3.75, 3.75]) box(fan, 1.03, 8.6, 1.55, mat.dark, x, 0, 0);
for (const y of [-3.75, 3.75]) box(fan, 7.5, 1.02, 1.55, mat.dark, 0, y, 0);
for (const x of [-3.74, 3.74]) for (const y of [-3.74, 3.74]) {
  cylinder(fan, 0.3, 0.1, mat.metal, x, y, 0.84, 8).rotation.x = Math.PI / 2;
}
const rotor = new T.Group();
fan.add(rotor);
cylinder(rotor, 1.05, 1.1, mat.hub, 0, 0, 0, 16).rotation.x = Math.PI / 2;
for (let index = 0; index < 5; index++) {
  const blade = new T.Group();
  blade.rotation.z = index * Math.PI * 2 / 5;
  rotor.add(blade);
  const shape = new T.Shape().moveTo(0.45, -0.05).quadraticCurveTo(1.7, 0.6, 2.92, 0.25)
    .quadraticCurveTo(3.04, -0.45, 2.3, -0.84).quadraticCurveTo(1.13, -0.73, 0.45, -0.05);
  mesh(blade, new T.ExtrudeGeometry(shape, { depth: 0.27, bevelEnabled: false }), mat.shell, 0, 0, 0);
}

const beamMaterials = [0x65add2, 0x73e3d0, 0x65add2].map((color) =>
  new T.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide }));
const beams = beamMaterials.map((surface, index) => {
  const direction = [44, 0, -44][index] * Math.PI / 180;
  const aperture = [30, 11, 30][index] * Math.PI / 180;
  const geometry = new T.BufferGeometry();
  const vertices = [];
  for (let slice = 0; slice < 12; slice++) {
    for (const fraction of [slice / 12, (slice + 1) / 12]) {
      if (fraction === slice / 12) vertices.push(0, 0.23, 8.5);
      const theta = direction + (fraction * 2 - 1) * aperture;
      vertices.push(Math.sin(theta) * 35, 0.23, 8.5 + Math.cos(theta) * 35);
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  return mesh(robot, geometry, surface, 0, 0, 0, false);
});

const airflow = new T.Group();
robot.add(airflow);
const airflowDots = Array.from({ length: 20 }, (_, index) => {
  const surface = new T.MeshBasicMaterial({ color: 0x91efda, transparent: true, opacity: 0, depthWrite: false });
  return mesh(airflow, new T.SphereGeometry(0.26 + index % 3 * 0.06, 6, 4), surface, 0, 0, 0, false);
});

const fireStage = new T.Group();
scene.add(fireStage);
const flameOuter = new T.MeshBasicMaterial({ color: 0xf26323 });
const flameInner = new T.MeshBasicMaterial({ color: 0xffc75c });
const ember = new T.MeshBasicMaterial({ color: 0xffb174 });

function makeFireView(fire) {
  const prop = new T.Group();
  prop.position.set(fire.x, 0, fire.z);
  fireStage.add(prop);
  const base = cylinder(prop, 5.6, 0.65, mat.base, 0, 0.35, 0, 12);
  base.rotation.y = fire.phase;
  if (fire.kind === 0) cylinder(prop, 1.75, 2.9, mat.white, 0, 2.15, 0);
  if (fire.kind === 1) {
    cylinder(prop, 2.65, 1.55, mat.tin, 0, 1.42, 0);
    cylinder(prop, 1.9, 0.45, mat.white, 0, 2.22, 0);
  }
  if (fire.kind === 2) {
    box(prop, 5.2, 1.9, 5.2, mat.tin, 0, 1.6, 0).rotation.y = 0.35;
    cylinder(prop, 1.27, 1.05, mat.white, 0, 2.78, 0, 12);
  }
  const glow = mesh(prop, new T.RingGeometry(5.9, 6.4, 32),
    new T.MeshBasicMaterial({ color: 0xff874f, side: T.DoubleSide, transparent: true, opacity: 0.82 }), 0, 0.11, 0, false);
  glow.rotation.x = -Math.PI / 2;
  const flame = new T.Group();
  flame.position.y = [3.5, 2.53, 3.35][fire.kind];
  prop.add(flame);
  const outer = mesh(flame, new T.LatheGeometry([[0, 0], [1.75, 0.65], [1.9, 1.8], [1.3, 3.5], [0.7, 4.8], [0, 6.1]].map(([x, y]) => new T.Vector2(x, y)), 13), flameOuter, 0, 0, 0, false);
  outer.rotation.z = -0.12;
  mesh(flame, new T.LatheGeometry([[0, 0], [1, 0.55], [1.02, 1.3], [0.55, 2.85], [0, 3.55]].map(([x, y]) => new T.Vector2(x, y)), 10), flameInner, 0, 0, 1.0, false);
  const sparks = Array.from({ length: 5 }, () => mesh(flame, new T.OctahedronGeometry(0.24), ember, 0, 0, 0, false));
  return { prop, glow, flame, sparks };
}

let simulation;
let fireViews;
const scenarioParams = new URLSearchParams(location.search);
const requestedSeed = scenarioParams.get('seed');
const seedNumber = Number(requestedSeed);
const initialSeed = requestedSeed !== null && /^\d+$/.test(requestedSeed) && seedNumber <= 0xffffffff
  ? seedNumber : 314159;
const hasRequestedCandles = scenarioParams.get('scenario') === 'candles';
$('scenario').value = hasRequestedCandles ? 'candles' : 'empty';
$('shuffle').disabled = !hasRequestedCandles;
let hasCandles = hasRequestedCandles;
let playing = false;
let speed = 1;
let viewAngle = -0.51;
let elevation = 0.78;
let zoom = 1;
let following = false;
let frameWidth = 0;
let frameHeight = 0;
let viewDirty = true;

function syncCamera() {
  const aspect = frameWidth / Math.max(1, frameHeight);
  const framing = (following ? Math.max(31, 34 / aspect) : Math.max(128, 157 / aspect)) / zoom;
  camera.left = -framing * aspect;
  camera.right = framing * aspect;
  camera.top = framing;
  camera.bottom = -framing;
  const radius = 375;
  const x = following ? simulation.x : 0;
  const z = following ? simulation.z : 0;
  const y = following ? 4 : 0;
  camera.position.set(x + Math.sin(viewAngle) * Math.cos(elevation) * radius, y + Math.sin(elevation) * radius, z + Math.cos(viewAngle) * Math.cos(elevation) * radius);
  camera.lookAt(x, y, z);
  camera.updateProjectionMatrix();
  viewDirty = true;
}

new ResizeObserver(() => {
  frameWidth = stage.clientWidth;
  frameHeight = stage.clientHeight;
  renderer.setSize(frameWidth, frameHeight);
  syncCamera();
}).observe(stage);

let lastPointer;
renderer.domElement.addEventListener('pointerdown', (event) => {
  lastPointer = [event.clientX, event.clientY];
  renderer.domElement.setPointerCapture(event.pointerId);
});
renderer.domElement.addEventListener('pointermove', (event) => {
  if (!lastPointer) return;
  viewAngle -= (event.clientX - lastPointer[0]) * 0.009;
  elevation = Math.max(0.35, Math.min(1.56, elevation + (event.clientY - lastPointer[1]) * 0.006));
  lastPointer = [event.clientX, event.clientY];
  syncCamera();
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  renderer.domElement.addEventListener(name, () => { lastPointer = null; });
}
renderer.domElement.addEventListener('wheel', (event) => {
  event.preventDefault();
  zoom = Math.max(0.75, Math.min(1.9, zoom * Math.exp(-event.deltaY * 0.001)));
  syncCamera();
}, { passive: false });

let accumulator = 0;
let previousTime = performance.now();
let lastState = '';
let lastFireCount = -1;
let lastEventCount = -1;
let lastUiTime = -200;
let previousSimulationTime = 0;

function setPlaying(value) {
  playing = value;
  $('play').textContent = value ? 'Pause' : simulation.time > 0 ? 'Resume' : 'Start simulation';
  $('running').textContent = value ? 'Running' : simulation.time > 0 ? 'Paused' : 'Ready';
  $('running').dataset.live = value;
  if (!value) accumulator = 0;
}

function reset(seed) {
  setPlaying(false);
  simulation = new Simulation(seed, { candles: hasCandles });
  for (const prop of [...fireStage.children]) {
    prop.traverse((item) => {
      if (item.isMesh) item.geometry.dispose();
      if (item.isMesh && item.geometry.type === 'RingGeometry') item.material.dispose();
    });
    fireStage.remove(prop);
  }
  fireViews = simulation.fires.map(makeFireView);
  $('seed').textContent = String(seed).padStart(6, '0');
  lastState = '';
  lastFireCount = -1;
  lastEventCount = -1;
  lastUiTime = -200;
  previousSimulationTime = 0;
  rotor.rotation.z = 0;
  wheels.forEach((wheel) => { wheel.rotation.x = 0; });
  if (frameWidth > 0) syncCamera();
  setPlaying(false);
  updateUi();
}

$('play').addEventListener('click', () => setPlaying(!playing));
$('reset').addEventListener('click', () => reset(simulation.seed));
$('shuffle').addEventListener('click', () => reset(100000 + Math.floor(Math.random() * 900000)));
$('scenario').addEventListener('change', (event) => {
  hasCandles = event.target.value === 'candles';
  $('shuffle').disabled = !hasCandles;
  reset(simulation.seed);
});
$('speed').addEventListener('change', (event) => { speed = Number(event.target.value); });
$('view').addEventListener('click', () => {
  const top = elevation < 1.42;
  elevation = top ? 1.55 : 0.78;
  viewAngle = top ? 0 : -0.51;
  zoom = 1;
  $('view').textContent = top ? 'Angled view' : 'Top view';
  syncCamera();
});
$('follow').addEventListener('click', () => {
  following = !following;
  $('follow').textContent = following ? 'Full arena' : 'Follow robot';
  $('follow').setAttribute('aria-pressed', String(following));
  zoom = 1;
  syncCamera();
});

function updateUi() {
  const finished = simulation.extinguished;
  const totalFires = simulation.fires.length;
  const firesCleared = totalFires > 0 && finished === totalFires && !simulation.fan;
  const state = simulation.time === 0 ? 'Ready to scan' : firesCleared ? 'All fires extinguished' : simulation.firmwareMode;
  if (state !== lastState) {
    lastState = state;
    $('state').textContent = state;
    $('state').dataset.fan = simulation.fan;
  }
  if (finished !== lastFireCount) {
    lastFireCount = finished;
    $('fire-count').textContent = totalFires > 0 ? `${finished} of ${totalFires}` : 'No candles';
    $('fire-progress').style.width = `${totalFires > 0 ? finished / totalFires * 100 : 0}%`;
  }
  if (lastEventCount !== simulation.events.length) {
    lastEventCount = simulation.events.length;
    $('events').replaceChildren(...(simulation.events.length ? simulation.events.slice().reverse().map((event) => {
      const item = document.createElement('li');
      item.textContent = `${(event.time / 1000).toFixed(1)} s  ·  ${event.label}`;
      return item;
    }) : [Object.assign(document.createElement('li'), { textContent: totalFires > 0 ? 'No fires extinguished yet.' : 'No flames in this run.' })]));
  }
  $('runtime').textContent = `${(simulation.time / 1000).toFixed(1)} s`;
  for (const [index, name] of ['left', 'center', 'right'].entries()) {
    $(`${name}-ir`).textContent = simulation.ir[index];
    $(`${name}-bar`).style.width = `${simulation.ir[index] / 1023 * 100}%`;
  }
  $('distance').textContent = simulation.distance === null ? '—' : `${simulation.distance.toFixed(1)} cm`;
  $('echo-target').textContent = simulation.echoTarget ?? '—';
  const wheelLabel = (value) => Math.abs(value) < 0.03 ? 'Stopped' : `${value > 0 ? 'Forward' : 'Reverse'} ${Math.round(Math.abs(value) * 100)}%`;
  $('left-wheel').textContent = wheelLabel(simulation.left);
  $('right-wheel').textContent = wheelLabel(simulation.right);
  $('fan').textContent = simulation.fan ? 'On' : 'Off';
  $('fan').dataset.active = simulation.fan;
}

function draw(now) {
  const realDelta = Math.min(now - previousTime, 80);
  previousTime = now;
  if (playing) {
    accumulator = Math.min(100, accumulator + realDelta * speed);
    const deadline = performance.now() + 12;
    while (accumulator >= Simulation.intervalMs && performance.now() < deadline) {
      simulation.step();
      accumulator -= Simulation.intervalMs;
    }
    if (simulation.fires.length > 0 && simulation.extinguished === simulation.fires.length && !simulation.fan) setPlaying(false);
  }
  const delta = (simulation.time - previousSimulationTime) / 1000;
  previousSimulationTime = simulation.time;
  if (now - lastUiTime >= 100) {
    updateUi();
    lastUiTime = now;
  }
  if (delta === 0 && !viewDirty) {
    requestAnimationFrame(draw);
    return;
  }
  const sceneTime = simulation.time / 1000;
  robot.position.set(simulation.x, 0, simulation.z);
  robot.rotation.y = Math.PI / 2 - simulation.heading;
  if (following && delta > 0) syncCamera();
  wheels[0].rotation.x -= simulation.left * delta * 15;
  wheels[1].rotation.x -= simulation.right * delta * 15;
  rotor.rotation.z += simulation.fan ? delta * 30 : 0;
  airflow.visible = simulation.fan;
  if (simulation.fan) airflowDots.forEach((dot, index) => {
    const phase = (sceneTime * 1.85 + index / airflowDots.length) % 1;
    dot.position.set(Math.sin(phase * 5.3 + index * 2.1) * (1 + phase * 3.5), 10.5 - 6.9 * phase + Math.cos(index) * phase, 5.5 + 29 * phase);
    dot.material.opacity = 0.76 * (1 - phase);
  });
  for (let index = 0; index < 3; index++) {
    const strength = simulation.ir[index] / 1023;
    beams[index].material.opacity = strength >= 0.49 ? 0.2 * strength : 0;
    irHeads[index].emissiveIntensity = strength >= 0.49 ? strength * 1.8 : 0;
  }
  for (const [index, fire] of simulation.fires.entries()) {
    const { glow, flame, sparks } = fireViews[index];
    const phase = sceneTime * 9 + fire.phase;
    flame.visible = fire.active;
    glow.material.color.setHex(fire.active ? 0xff874f : 0x6cae9c);
    glow.material.opacity = fire.active ? 0.72 + Math.sin(phase * 0.45) * 0.14 : 0.42;
    if (!fire.active) continue;
    const shrinking = 1 - 0.42 * fire.exposure / (950 + fire.kind * 230);
    flame.scale.set(shrinking * (0.93 + 0.13 * Math.sin(phase)), shrinking * (1 + 0.12 * Math.cos(phase * 1.3)), shrinking);
    flame.rotation.y = viewAngle;
    for (const [sparkIndex, spark] of sparks.entries()) {
      const rise = (sceneTime * 1.0 + sparkIndex / sparks.length + fire.phase) % 1;
      spark.position.set(Math.sin(phase * 0.5 + sparkIndex) * rise * 2.4, 3 + rise * 7, Math.cos(sparkIndex) * rise * 2.3);
      spark.scale.setScalar(1 - rise * 0.85);
    }
  }
  renderer.render(scene, camera);
  viewDirty = false;
  requestAnimationFrame(draw);
}

simulation = new Simulation(initialSeed, { candles: hasCandles });
reset(initialSeed);
requestAnimationFrame(draw);
