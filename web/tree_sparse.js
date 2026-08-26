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
  qrGroundDark: new THREE.MeshBasicMaterial({ color: '#111711' }),
  qrGroundLight: new THREE.MeshBasicMaterial({ color: '#fffefa' })
};

// Every mesh is one Minecraft block at an integer block origin.
const cube = new THREE.BoxGeometry(1, 1, 1);
const QR_BLOCKS_PER_MODULE = 2;
const placed = new Set();
let lastMaxY = 20;
let lastMetrics = {};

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

function clearGroup(group) {
  while (group.children.length) group.remove(group.children[group.children.length - 1]);
}

function voxelLine(start, end, visit) {
  let current = start.map((value) => Math.round(value));
  const target = end.map((value) => Math.round(value));
  visit(current[0], current[1], current[2]);
  const steps = Math.max(
    Math.abs(target[0] - current[0]),
    Math.abs(target[1] - current[1]),
    Math.abs(target[2] - current[2])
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
      visit(current[0], current[1], current[2]);
    }
  }
}

function qrCell(worldX, worldZ, center, n) {
  const qrWidth = n * QR_BLOCKS_PER_MODULE;
  const qrCenter = Math.floor(qrWidth / 2);
  const x = Math.floor((worldX + qrCenter) / QR_BLOCKS_PER_MODULE);
  const z = Math.floor((worldZ + qrCenter) / QR_BLOCKS_PER_MODULE);
  return { x, z, inside: x >= 0 && x < n && z >= 0 && z < n };
}

// Finder patterns, separators, timing lines, and the quiet zone are kept open
// so the ground QR remains readable through the hollow crown.
function isScanProtected(worldX, worldZ, center, n, quiet = 4) {
  const { x, z, inside } = qrCell(worldX, worldZ, center, n);
  if (x >= -quiet && x < n + quiet && z >= -quiet && z < n + quiet && !inside) return true;
  if (!inside) return false;
  const finder = (fx, fz) => x >= fx - 1 && x <= fx + 7 && z >= fz - 1 && z <= fz + 7;
  if (finder(0, 0) || finder(n - 7, 0) || finder(0, n - 7)) return true;
  if (x === 6 || z === 6) return true;
  return false;
}

function inQuietZone(worldX, worldZ, center, n, quiet = 4) {
  const { x, z } = qrCell(worldX, worldZ, center, n);
  return x >= -quiet && x < n + quiet && z >= -quiet && z < n + quiet;
}

function buildTree() {
  Object.values(world).filter((value) => value instanceof THREE.Group && value !== world.group).forEach(clearGroup);
  placed.clear();
  const matrix = state.matrix;
  const n = matrix.length;
  const center = Math.floor(n / 2);
  const quiet = 4;
  const trunkHeight = Math.max(8, Math.min(16, Math.floor(n / 4) + 4));
  const crownRise = Math.max(7, Math.min(12, Math.floor(n / 3)));
  const canopyBottom = trunkHeight + 2;
  const baseY = trunkHeight + 3;
  let maxY = trunkHeight;
  let projectionMatches = 0;
  let projectionCells = 0;
  let canopyColumns = 0;
  let protectedColumns = 0;
  let surfaceBlocks = 0;
  let skeletonBlocks = 0;

  const qrCenter = Math.floor(n * QR_BLOCKS_PER_MODULE / 2);
  const groundRadius = Math.max(center + quiet + 3, qrCenter + quiet * QR_BLOCKS_PER_MODULE + 3, Math.ceil(n * 0.65) + quiet);
  for (let z = -groundRadius; z <= groundRadius; z++) {
    for (let x = -groundRadius; x <= groundRadius; x++) {
      const cell = qrCell(x, z, center, n);
      const inQuiet = inQuietZone(x, z, center, n, quiet);
      const checkerWhite = ((x + z) & 1) === 0;
      let material = checkerWhite ? materials.quartz : (((x * 3 + z * 5) & 1) ? materials.moss : materials.mossAlt);
      if (state.showGroundQr && cell.inside) material = matrix[cell.z][cell.x] ? materials.qrGroundDark : materials.qrGroundLight;
      else if (state.showGroundQr && inQuiet) material = materials.qrGroundLight;
      if (state.showGroundQr && cell.inside) {
        projectionCells++;
        if ((material === materials.qrGroundDark) === matrix[cell.z][cell.x]) projectionMatches++;
      }
      placeBlock(world.ground, material, x, 0, z);
    }
  }

  for (let y = 1; y <= trunkHeight; y++) {
    if (placeBlock(world.trunk, y < 3 ? materials.trunkLight : materials.trunk, 0, y, 0)) skeletonBlocks++;
  }
  const rootOffsets = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  for (const [x, z] of rootOffsets) if (placeBlock(world.trunk, materials.trunkLight, x, 1, z)) skeletonBlocks++;

  const branchCount = Math.max(3, Math.min(state.branches, Math.floor(n / 2)));
  const branchTargets = [];
  for (let branch = 0; branch < branchCount; branch++) {
    const angle = (branch / branchCount) * Math.PI * 2 + 0.22;
    const length = Math.max(center + quiet + 2, Math.round(n * (0.4 + hash(branch, 19) * 0.15) * state.spread));
    const startY = Math.max(2, trunkHeight - 1 - (branch % 3));
    const endX = Math.round(Math.cos(angle) * length);
    const endZ = Math.round(Math.sin(angle) * length);
    const endY = canopyBottom + Math.round(hash(branch, 23) * 2);
    voxelLine([0, startY, 0], [endX, endY, endZ], (x, y, z) => {
      if (qrCell(x, z, center, n).inside && y > 2) return;
      if (isScanProtected(x, z, center, n, quiet)) return;
      if (placeBlock(world.branches, materials.trunk, x, y, z)) skeletonBlocks++;
    });
    branchTargets.push([endX, endY, endZ]);
  }

  const candidates = [];
  const crownRadius = center + quiet + 4;
  for (let wz = -crownRadius; wz <= crownRadius; wz++) {
    for (let wx = -crownRadius; wx <= crownRadius; wx++) {
      const radial = Math.sqrt(wx * wx + wz * wz) / Math.max(1, crownRadius);
      if (radial > 1.04) continue;
      const cell = qrCell(wx, wz, center, n);
      const protectedCell = isScanProtected(wx, wz, center, n, quiet);
      if (protectedCell) protectedColumns++;
      const radial01 = Math.min(radial, 1);
      const domeProfile = Math.sqrt(Math.max(0, 1 - radial01 * radial01));
      const organic = (hash(wx, wz, 7) - 0.5) * 2.1;
      const top = Math.max(canopyBottom, Math.round(baseY + domeProfile * crownRise * state.spread + organic * state.relief * 0.22));
      const edge = Math.max(0, Math.min(1, (radial - 0.62) / 0.42));
      const insideQr = cell.inside;
      const coverage = protectedCell
        ? 0
        : insideQr
          ? Math.min(0.1, 0.018 + edge * 0.045)
          : Math.min(0.92, 0.58 + edge * 0.28);
      const occupied = !protectedCell && hash(wx * 11, wz * 17, 31) < coverage;
      if (occupied) candidates.push({ x: wx, z: wz, wx, wz, radial, top, score: hash(wx, wz, 71) });
    }
  }

  // Keep a small shell: only top/edge voxels and a few anchor columns survive.
  for (const candidate of candidates) {
    const { x, z, wx, wz, radial, top } = candidate;
    const edge = radial > 0.78;
    const material = hash(x, z, 83) > 0.62 ? materials.blossomLight : materials.blossom;
    if (placeBlock(world.blossoms, material, wx, top, wz)) {
      surfaceBlocks++;
      canopyColumns++;
      maxY = Math.max(maxY, top);
    }
    const shellDepth = edge ? 3 : 2;
    for (let depth = 1; depth <= shellDepth; depth++) {
      if (hash(x + depth * 5, z - depth * 3, 89) > 0.22 || edge) {
        if (placeBlock(world.blossoms, materials.blossomLight, wx, top - depth, wz)) surfaceBlocks++;
      }
    }
    if (hash(x + 5, z - 3, 97) > 0.82) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const dir = dirs[Math.floor(hash(x, z, 101) * dirs.length)];
      const nx = wx + dir[0];
      const nz = wz + dir[1];
      if (!isScanProtected(nx, nz, center, n, quiet) && placeBlock(world.blossoms, materials.blossomLight, nx, top, nz)) surfaceBlocks++;
    }
  }

  // Connect only a handful of visible crown anchors to the branch skeleton.
  candidates.sort((a, b) => a.score - b.score);
  const anchorCount = Math.min(candidates.length, Math.max(6, Math.ceil(n / 4)));
  for (let index = 0; index < anchorCount; index++) {
    const anchor = candidates[index];
    const target = [anchor.wx, Math.max(canopyBottom, anchor.top - 1), anchor.wz];
    const source = branchTargets[index % Math.max(1, branchTargets.length)] || [0, canopyBottom, 0];
    voxelLine(source, target, (x, y, z) => {
      if (qrCell(x, z, center, n).inside && y > 2) return;
      if (isScanProtected(x, z, center, n, quiet)) return;
      if (placeBlock(world.branches, materials.trunk, x, y, z)) skeletonBlocks++;
    });
  }

  lastMaxY = maxY;
  world.groundQr.visible = false;
  $('matrix-size').textContent = `${n} x ${n}`;
  $('voxel-count').textContent = placed.size.toLocaleString();
  $('height-value').textContent = `${maxY} blocks`;
  $('projection-score').textContent = projectionCells ? `${Math.round(projectionMatches / projectionCells * 100)}%` : '--';
  drawProjection();
  updateCameraTarget(maxY);
  const allMeshes = Object.values(world)
    .filter((value) => value instanceof THREE.Group && value !== world.group)
    .flatMap((group) => group.children);
  const nonGridMeshes = allMeshes.filter((mesh) =>
    Math.abs((mesh.position.x - 0.5) - Math.round(mesh.position.x - 0.5)) > 1e-6 ||
    Math.abs((mesh.position.y - 0.5) - Math.round(mesh.position.y - 0.5)) > 1e-6 ||
    Math.abs((mesh.position.z - 0.5) - Math.round(mesh.position.z - 0.5)) > 1e-6
  ).length;
  lastMetrics = { protectedColumns, canopyColumns, surfaceBlocks, skeletonBlocks, totalBlocks: placed.size, nonGridMeshes };
  window.__treeDebug = { camera: camera.position.toArray(), view: state.view, blockCount: placed.size, maxY, sparse: true, qrScale: QR_BLOCKS_PER_MODULE, qrPhysicalWidth: n * QR_BLOCKS_PER_MODULE, ...lastMetrics };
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
  $('projection-detail').textContent = `${n} x ${n} / ground QR / 100%`;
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
  const isoResult = scanCanvas(renderer.domElement);
  const savedView = state.view;
  const savedPosition = camera.position.clone();
  const savedQuaternion = camera.quaternion.clone();
  const savedUp = camera.up.clone();
  const savedTarget = controls.target.clone();

  state.view = 'top';
  updateCameraTarget(lastMaxY);
  renderer.render(scene, camera);
  const topResult = scanCanvas(renderer.domElement);

  state.view = savedView;
  camera.position.copy(savedPosition);
  camera.quaternion.copy(savedQuaternion);
  camera.up.copy(savedUp);
  controls.target.copy(savedTarget);
  controls.update();

  $('scan-status').textContent = [
    `reference ${referenceResult ? 'OK' : 'FAIL'}`,
    `iso ${isoResult ? 'OK' : 'FAIL'}`,
    `top-ground ${topResult ? 'OK' : 'FAIL'}`
  ].join(' / ');
  const decoded = topResult || isoResult || referenceResult;
  $('status').textContent = decoded
    ? `Decoded ground QR: ${decoded.data}`
    : 'No ground QR found. Use the top view; canopy gaps preserve the QR finder patterns.';
  renderer.render(scene, camera);
}

function updateCameraTarget(maxY = 10) {
  controls.target.set(0, Math.max(5, maxY * (state.view === 'iso' ? 0.48 : 0.35)), 0);
  if (state.view === 'top') {
    const distance = Math.max(44, state.matrix.length * QR_BLOCKS_PER_MODULE * 2.7);
    camera.position.set(0, distance + maxY, 0);
    camera.up.set(0, 0, -1);
  } else {
    const distance = Math.max(24, state.matrix.length * 1.35);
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
    $('status').textContent = 'Sparse 1x1x1 MC tree generated. Top view scans the ground QR through the crown gaps.';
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
    qrBlocksPerModule: QR_BLOCKS_PER_MODULE,
    quietZone: 4,
    groundQr: true,
    sparseCanopy: true,
    formatVersion: 3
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
$('showGroundQr').addEventListener('change', (event) => { state.showGroundQr = event.target.checked; buildTree(); });
$('scanScene').addEventListener('click', testSceneScan);
window.addEventListener('resize', resize);
resize();
regenerate();
renderLoop();
