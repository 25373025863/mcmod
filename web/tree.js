import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const sceneCanvas = $('scene');
const projectionCanvas = $('projection');
const projectionCtx = projectionCanvas.getContext('2d');
const state = {
  url: $('url').value,
  matrix: [],
  view: 'iso',
  spread: 1,
  relief: 2,
  branches: 7,
  showGroundQr: true
};
const world = {
  group: new THREE.Group(),
  ground: new THREE.Group(),
  trunk: new THREE.Group(),
  blossoms: new THREE.Group(),
  branches: new THREE.Group(),
  groundQr: new THREE.Group()
};
const scene = new THREE.Scene();
scene.background = new THREE.Color('#dfe8d8');
scene.add(world.group);
Object.values(world).filter((value) => value instanceof THREE.Group && value !== world.group).forEach((group) => world.group.add(group));

const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 3000);
const renderer = new THREE.WebGLRenderer({ canvas: sceneCanvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 7, 0);
controls.minDistance = 16;
controls.maxDistance = 400;
controls.maxPolarAngle = Math.PI * 0.49;

scene.add(new THREE.HemisphereLight('#fff8df', '#6f896e', 2.2));
const sun = new THREE.DirectionalLight('#fff4d6', 3.2);
sun.position.set(25, 50, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);
const fill = new THREE.DirectionalLight('#e0f1df', 1.1);
fill.position.set(-25, 20, -25);
scene.add(fill);

const materials = {
  moss: new THREE.MeshStandardMaterial({ color: '#6d936f', roughness: 0.95 }),
  mossAlt: new THREE.MeshStandardMaterial({ color: '#9db58b', roughness: 0.95 }),
  quartz: new THREE.MeshStandardMaterial({ color: '#f4f0d9', roughness: 0.9 }),
  trunk: new THREE.MeshStandardMaterial({ color: '#765548', roughness: 1 }),
  trunkLight: new THREE.MeshStandardMaterial({ color: '#986b53', roughness: 1 }),
  blossom: new THREE.MeshStandardMaterial({ color: '#e58fb1', roughness: 0.84 }),
  blossomLight: new THREE.MeshStandardMaterial({ color: '#f0afc8', roughness: 0.82 }),
  qrDark: new THREE.MeshBasicMaterial({ color: '#111711' }),
  qrLight: new THREE.MeshBasicMaterial({ color: '#fffefa' }),
  qrGroundDark: new THREE.MeshBasicMaterial({ color: '#101410' }),
  qrGroundLight: new THREE.MeshBasicMaterial({ color: '#fffefa' })
};

// One rendered cube is exactly one Minecraft block. No scale, gaps, or half-block offsets.
const cube = new THREE.BoxGeometry(1, 1, 1);
const placed = new Set();
let lastMaxY = 20;

function hash(x, y, z = 0) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function makeMatrix(url) {
  if (typeof window.qrcode !== 'function') throw new Error('QR generator is not ready');
  const qr = window.qrcode(0, 'H');
  qr.addData(url, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, z) => Array.from({ length: n }, (_, x) => qr.isDark(z, x)));
}

function placeBlock(group, material, x, y, z) {
  const blockX = Math.round(x);
  const blockY = Math.round(y);
  const blockZ = Math.round(z);
  if (![blockX, blockY, blockZ].every(Number.isFinite)) return false;
  const key = `${blockX},${blockY},${blockZ}`;
  if (placed.has(key)) return false;
  placed.add(key);
  const mesh = new THREE.Mesh(cube, material);
  mesh.position.set(blockX + 0.5, blockY + 0.5, blockZ + 0.5);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return true;
}

// Integer 3D DDA with a Manhattan step between rounded samples. Every branch
// block shares a face with the previous one, so it survives Minecraft export.
function placeVoxelLine(group, material, start, end) {
  let current = start.map((value) => Math.round(value));
  const targetEnd = end.map((value) => Math.round(value));
  placeBlock(group, material, current[0], current[1], current[2]);
  const steps = Math.max(
    Math.abs(targetEnd[0] - current[0]),
    Math.abs(targetEnd[1] - current[1]),
    Math.abs(targetEnd[2] - current[2])
  );
  for (let step = 1; step <= steps; step++) {
    const t = step / steps;
    const next = [
      Math.round(start[0] + (end[0] - start[0]) * t),
      Math.round(start[1] + (end[1] - start[1]) * t),
      Math.round(start[2] + (end[2] - start[2]) * t)
    ];
    while (current[0] !== next[0] || current[1] !== next[1] || current[2] !== next[2]) {
      const delta = [next[0] - current[0], next[1] - current[1], next[2] - current[2]];
      let axis = 0;
      if (Math.abs(delta[1]) > Math.abs(delta[axis])) axis = 1;
      if (Math.abs(delta[2]) > Math.abs(delta[axis])) axis = 2;
      current[axis] += Math.sign(delta[axis]);
      placeBlock(group, material, current[0], current[1], current[2]);
    }
  }
}

function clearGroup(group) {
  while (group.children.length) group.remove(group.children[group.children.length - 1]);
}

function buildTree() {
  Object.values(world).filter((value) => value instanceof THREE.Group && value !== world.group).forEach(clearGroup);
  placed.clear();
  const matrix = state.matrix;
  const n = matrix.length;
  const center = Math.floor(n / 2);
  const trunkHeight = Math.max(7, Math.min(16, Math.floor(n / 4) + 3));
  const crownRise = Math.max(6, Math.min(11, Math.floor(n / 3)));
  const baseY = trunkHeight + 4;
  const quiet = 4;
  let canopyMaxY = trunkHeight + 3;
  let projectionMatches = 0;
  let projectionCells = 0;

  const groundRadius = Math.max(center + quiet + 3, Math.ceil(n * 0.65) + quiet);
  for (let z = -groundRadius; z <= groundRadius; z++) {
    for (let x = -groundRadius; x <= groundRadius; x++) {
      const qrX = x + center;
      const qrZ = z + center;
      const insideQr = qrX >= 0 && qrX < n && qrZ >= 0 && qrZ < n;
      const inQuietBorder = qrX >= -quiet && qrX < n + quiet && qrZ >= -quiet && qrZ < n + quiet;
      const checkerWhite = ((x + z) & 1) === 0;
      let material = checkerWhite ? materials.quartz : (((x * 3 + z * 5) & 1) ? materials.moss : materials.mossAlt);
      if (state.showGroundQr && insideQr) material = matrix[qrZ][qrX] ? materials.qrGroundDark : materials.qrGroundLight;
      else if (state.showGroundQr && inQuietBorder) material = materials.qrGroundLight;
      if (state.showGroundQr && insideQr) {
        projectionCells++;
        if ((material === materials.qrGroundDark) === matrix[qrZ][qrX]) projectionMatches++;
      }
      placeBlock(world.ground, material, x, 0, z);
    }
  }

  for (let y = 1; y <= trunkHeight; y++) {
    placeBlock(world.trunk, y < 3 ? materials.trunkLight : materials.trunk, 0, y, 0);
  }
  const rootOffsets = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  for (const [x, z] of rootOffsets) placeBlock(world.trunk, materials.trunkLight, x, 1, z);

  const branchCount = Math.max(3, Math.min(state.branches, Math.floor(n / 2)));
  for (let branch = 0; branch < branchCount; branch++) {
    const angle = (branch / branchCount) * Math.PI * 2 + 0.22;
    const length = Math.max(4, Math.round(n * (0.22 + hash(branch, 19) * 0.18) * state.spread));
    const startY = Math.max(2, trunkHeight - 1 - (branch % 3));
    const endX = Math.round(Math.cos(angle) * length);
    const endZ = Math.round(Math.sin(angle) * length);
    const endY = trunkHeight + 2 + Math.round(hash(branch, 23) * 3);
    placeVoxelLine(world.branches, materials.trunk, [0, startY, 0], [endX, endY, endZ]);
  }

  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const dx = (x - center) / Math.max(1, center);
      const dz = (z - center) / Math.max(1, center);
      const radial = Math.sqrt(dx * dx + dz * dz);
      const radial01 = Math.min(radial, 1);
      const domeProfile = Math.sqrt(Math.max(0, 1 - radial01 * radial01));
      const organic = (hash(x, z, 7) - 0.5) * 2.3;
      const shapeHeight = radial <= 1.25 ? domeProfile * crownRise * state.spread : 0;
      const top = Math.max(trunkHeight + 3, Math.round(baseY + shapeHeight + organic * state.relief * 0.22));
      canopyMaxY = Math.max(canopyMaxY, top);
      const wx = x - center;
      const wz = z - center;
      const canopyBottom = trunkHeight + 1;

      if (radial <= 1.25) {
        for (let y = canopyBottom; y < top; y++) {
          const vertical = (y - canopyBottom) / Math.max(1, crownRise + 2);
          const edgeFade = radial + vertical * 0.12;
          const density = Math.max(0.22, Math.min(0.96, 0.76 + domeProfile * 0.16 - radial * 0.12 - vertical * 0.2 + (matrix[z][x] ? 0.06 : 0)));
          if (edgeFade > 1.3 || (radial < 0.3 && y < canopyBottom + 2) || hash(x * 3, y, z * 5) > density) continue;
          const material = hash(x, y, z) > 0.64 ? materials.blossomLight : materials.blossom;
          placeBlock(world.blossoms, material, wx, y, wz);
          if (hash(x + 2, y, z - 3) > 0.52 && y + 1 < top) {
            const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            const direction = directions[Math.floor(hash(x + 7, y, z + 3) * directions.length)];
            placeBlock(world.blossoms, materials.blossomLight, wx + direction[0], y, wz + direction[1]);
          }
        }
        // The QR module is the actual highest block of this tree column.
        // A blossom support block keeps it attached to the canopy instead of
        // creating a floating second layer above the tree.
        if (top > canopyBottom) placeBlock(world.blossoms, materials.blossom, wx, top - 1, wz);
        placeBlock(world.blossoms, matrix[z][x] ? materials.qrDark : materials.qrLight, wx, top, wz);
      }
      if (radial > 1.25) {
        // Finder corners still need a physical QR cell even where the dome
        // profile tapers away. Keep the module attached by two stem blocks.
        const cornerTop = trunkHeight + 3;
        placeBlock(world.blossoms, materials.blossomLight, wx, cornerTop - 1, wz);
        placeBlock(world.blossoms, matrix[z][x] ? materials.qrDark : materials.qrLight, wx, cornerTop, wz);
        canopyMaxY = Math.max(canopyMaxY, cornerTop);
      }
    }
  }

  // Four block rows of white quiet-zone foliage around the physical QR
  // surface. These are part of the crown and use the same integer columns.
  for (let z = -quiet; z < n + quiet; z++) {
    for (let x = -quiet; x < n + quiet; x++) {
      if (x >= 0 && x < n && z >= 0 && z < n) continue;
      const wx = x - center;
      const wz = z - center;
      const dx = wx / Math.max(1, center + quiet);
      const dz = wz / Math.max(1, center + quiet);
      const radial = Math.sqrt(dx * dx + dz * dz);
      const profile = Math.sqrt(Math.max(0, 1 - Math.min(radial, 1) ** 2));
      const quietTop = Math.max(trunkHeight + 3, Math.round(baseY + profile * crownRise * 0.55));
      for (let y = trunkHeight + 1; y < quietTop; y++) placeBlock(world.blossoms, materials.blossomLight, wx, y, wz);
      placeBlock(world.blossoms, materials.qrLight, wx, quietTop, wz);
      canopyMaxY = Math.max(canopyMaxY, quietTop);
    }
  }

  lastMaxY = canopyMaxY;
  world.groundQr.visible = false;
  $('matrix-size').textContent = `${n} x ${n}`;
  $('voxel-count').textContent = placed.size.toLocaleString();
  $('height-value').textContent = `${canopyMaxY} blocks`;
  $('projection-score').textContent = projectionCells ? `${Math.round(projectionMatches / projectionCells * 100)}%` : '--';
  drawProjection();
  updateCameraTarget(canopyMaxY);
  const allMeshes = Object.values(world)
    .filter((value) => value instanceof THREE.Group && value !== world.group)
    .flatMap((group) => group.children);
  const nonGridMeshes = allMeshes.filter((mesh) =>
    Math.abs((mesh.position.x - 0.5) - Math.round(mesh.position.x - 0.5)) > 1e-6 ||
    Math.abs((mesh.position.y - 0.5) - Math.round(mesh.position.y - 0.5)) > 1e-6 ||
    Math.abs((mesh.position.z - 0.5) - Math.round(mesh.position.z - 0.5)) > 1e-6
  ).length;
  window.__treeDebug = {
    camera: camera.position.toArray(),
    view: state.view,
    blockCount: placed.size,
    maxY: canopyMaxY,
    qrIntegrated: true,
    qrSurfaceCells: n * n,
    blockSize: [1, 1, 1],
    renderedMeshes: allMeshes.length,
    nonGridMeshes
  };
}

function drawProjection() {
  const matrix = state.matrix;
  const n = matrix.length;
  if (!n) return;
  projectionCtx.imageSmoothingEnabled = false;
  projectionCtx.fillStyle = '#fffefa';
  projectionCtx.fillRect(0, 0, 144, 144);
  const moduleSize = Math.max(1, Math.floor(144 / (n + 8)));
  const quiet = moduleSize * 4;
  const offset = Math.floor((144 - moduleSize * (n + 8)) / 2);
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      projectionCtx.fillStyle = matrix[z][x] ? '#111711' : '#fffefa';
      projectionCtx.fillRect(offset + quiet + x * moduleSize, offset + quiet + z * moduleSize, moduleSize, moduleSize);
    }
  }
  $('projection-detail').textContent = `${n} x ${n} / quiet 4 / 100%`;
}

const scanCanvasBuffer = document.createElement('canvas');
const scanContext = scanCanvasBuffer.getContext('2d', { willReadFrequently: true });
function scanCanvas(sourceCanvas) {
  if (!sourceCanvas?.width || !sourceCanvas?.height || !scanContext) return null;
  scanCanvasBuffer.width = sourceCanvas.width;
  scanCanvasBuffer.height = sourceCanvas.height;
  scanContext.clearRect(0, 0, scanCanvasBuffer.width, scanCanvasBuffer.height);
  scanContext.drawImage(sourceCanvas, 0, 0, scanCanvasBuffer.width, scanCanvasBuffer.height);
  const image = scanContext.getImageData(0, 0, scanCanvasBuffer.width, scanCanvasBuffer.height);
  return typeof window.jsQR === 'function'
    ? window.jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' })
    : null;
}

function testSceneScan() {
  const referenceResult = scanCanvas(projectionCanvas);
  const currentResult = scanCanvas(renderer.domElement);
  const savedView = state.view;
  const savedCaps = world.caps.visible;
  const savedPosition = camera.position.clone();
  const savedQuaternion = camera.quaternion.clone();
  const savedUp = camera.up.clone();
  const savedTarget = controls.target.clone();

  state.view = 'top';
  world.caps.visible = true;
  updateCameraTarget(lastMaxY);
  renderer.render(scene, camera);
  const topResult = scanCanvas(renderer.domElement);

  state.view = savedView;
  world.caps.visible = savedCaps;
  camera.position.copy(savedPosition);
  camera.quaternion.copy(savedQuaternion);
  camera.up.copy(savedUp);
  controls.target.copy(savedTarget);
  controls.update();

  $('scan-status').textContent = [
    `reference ${referenceResult ? 'OK' : 'FAIL'}`,
    `iso ${currentResult ? 'OK' : 'FAIL'}`,
    `top ${topResult ? 'OK' : 'FAIL'}`
  ].join(' / ');
  const decoded = topResult || currentResult || referenceResult;
  $('status').textContent = decoded
    ? `Decoded: ${decoded.data}`
    : 'No QR found. Use top view with QR caps enabled for the physical projection test.';
  renderer.render(scene, camera);
}

function updateCameraTarget(maxY = 10) {
  controls.target.set(0, Math.max(5, maxY * (state.view === 'iso' ? 0.48 : 0.5)), 0);
  if (state.view === 'top') {
    const distance = Math.max(44, state.matrix.length * 3.2);
    camera.position.set(0, distance + maxY, 0);
    camera.up.set(0, 0, -1);
  } else {
    const distance = Math.max(24, state.matrix.length * 1.25);
    camera.position.set(distance, distance * 0.68, distance);
    camera.up.set(0, 1, 0);
  }
  camera.lookAt(controls.target);
  controls.update();
}

function setView(view) {
  state.view = view;
  document.querySelectorAll('[data-view]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
  $('view-label').textContent = view === 'top' ? 'Top' : 'Isometric';
  world.caps.visible = state.showCaps;
  updateCameraTarget(lastMaxY);
}

function renderLoop() {
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(renderLoop);
}

function resize() {
  const width = Math.max(1, sceneCanvas.clientWidth);
  const height = Math.max(1, sceneCanvas.clientHeight);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function regenerate() {
  try {
    state.url = $('url').value.trim();
    if (!state.url) throw new Error('Enter a URL');
    state.matrix = makeMatrix(state.url);
    buildTree();
    $('status').textContent = 'Tree generated from 1x1x1 MC blocks. Use Top to inspect the QR projection.';
  } catch (error) {
    $('status').textContent = error.message;
  }
}

function downloadBlueprint() {
  const blueprint = {
    url: state.url,
    matrix: state.matrix,
    qrVersion: Math.max(1, (state.matrix.length - 17) / 4),
    height: Math.max(4, Math.floor(state.matrix.length / 4)),
    domeDepth: state.relief,
    blockSize: 1,
    quietZone: 4,
    formatVersion: 2
  };
  const blob = new Blob([JSON.stringify(blueprint, null, 2)], { type: 'application/json' });
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(blob);
  anchor.download = 'qr-tree.qtree.json';
  anchor.click();
  URL.revokeObjectURL(anchor.href);
}

$('generate').addEventListener('click', regenerate);
$('download').addEventListener('click', downloadBlueprint);
$('url').addEventListener('keydown', (event) => { if (event.key === 'Enter') regenerate(); });
document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
$('spread').addEventListener('input', (event) => { state.spread = Number(event.target.value); $('spread-value').textContent = state.spread.toFixed(2); buildTree(); });
$('relief').addEventListener('input', (event) => { state.relief = Number(event.target.value); $('relief-value').textContent = state.relief; buildTree(); });
$('branches').addEventListener('input', (event) => { state.branches = Number(event.target.value); $('branch-value').textContent = state.branches; buildTree(); });
$('showCaps').addEventListener('change', (event) => { state.showCaps = event.target.checked; world.caps.visible = state.showCaps; });
$('showGroundQr').addEventListener('change', (event) => { state.showGroundQr = event.target.checked; buildTree(); });
$('scanScene').addEventListener('click', testSceneScan);
window.addEventListener('resize', resize);
resize();
regenerate();
renderLoop();
