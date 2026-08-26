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
  branches: 7
};
const world = {
  group: new THREE.Group(),
  ground: new THREE.Group(),
  trunk: new THREE.Group(),
  branches: new THREE.Group(),
  blossoms: new THREE.Group()
};
const scene = new THREE.Scene();
const isometricBackground = new THREE.Color('#dfe8d8');
const topBackground = new THREE.Color('#91bd59');
scene.background = isometricBackground;
scene.add(world.group);
Object.values(world).filter((value) => value instanceof THREE.Group && value !== world.group).forEach((group) => world.group.add(group));

const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 3000);
const topCamera = new THREE.OrthographicCamera(-20, 20, 20, -20, 0.1, 3000);
const renderer = new THREE.WebGLRenderer({ canvas: sceneCanvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 10, 0);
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

const textureLoader = new THREE.TextureLoader();
function loadMinecraftTexture(fileName) {
  const texture = textureLoader.load(`./assets/minecraft/1.21.1/block/${fileName}.png`);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapNearestFilter;
  return texture;
}

const blockTextures = {
  grassTop: loadMinecraftTexture('grass_block_top'),
  grassSide: loadMinecraftTexture('grass_block_side'),
  dirt: loadMinecraftTexture('dirt'),
  cherryLog: loadMinecraftTexture('cherry_log'),
  cherryLogTop: loadMinecraftTexture('cherry_log_top'),
  strippedCherryLog: loadMinecraftTexture('stripped_cherry_log'),
  strippedCherryLogTop: loadMinecraftTexture('stripped_cherry_log_top'),
  cherryLeaves: loadMinecraftTexture('cherry_leaves')
};

const originalCherryLeavesMaterial = new THREE.MeshStandardMaterial({
  map: blockTextures.cherryLeaves,
  roughness: 1,
  alphaTest: 0.5,
  side: THREE.DoubleSide
});
const originalCherryLeavesTopMaterial = new THREE.MeshBasicMaterial({
  map: blockTextures.cherryLeaves,
  alphaTest: 0.5,
  side: THREE.DoubleSide
});

const materials = {
  moss: new THREE.MeshStandardMaterial({ map: blockTextures.grassTop, color: '#7fb238', roughness: 1 }),
  mossAlt: new THREE.MeshStandardMaterial({ map: blockTextures.grassTop, color: '#91bd59', roughness: 1 }),
  grassTop: new THREE.MeshBasicMaterial({ map: blockTextures.grassTop, color: '#91bd59' }),
  grassSide: new THREE.MeshStandardMaterial({ map: blockTextures.grassSide, roughness: 1 }),
  grassBottom: new THREE.MeshStandardMaterial({ map: blockTextures.dirt, roughness: 1 }),
  grassBlock: [],
  embeddedQrBlock: null,
  trunk: [],
  trunkLight: [],
  blossom: originalCherryLeavesMaterial,
  blossomLight: originalCherryLeavesMaterial,
  projectionBlossom: originalCherryLeavesMaterial,
  qrTop: originalCherryLeavesTopMaterial,
  qrLight: originalCherryLeavesMaterial
};
const cherryLogSide = new THREE.MeshStandardMaterial({ map: blockTextures.cherryLog, roughness: 1 });
const cherryLogTop = new THREE.MeshStandardMaterial({ map: blockTextures.cherryLogTop, roughness: 1 });
const strippedCherryLogSide = new THREE.MeshStandardMaterial({ map: blockTextures.strippedCherryLog, roughness: 1 });
const strippedCherryLogTop = new THREE.MeshStandardMaterial({ map: blockTextures.strippedCherryLogTop, roughness: 1 });
materials.grassBlock = [
  materials.grassSide,
  materials.grassSide,
  materials.grassTop,
  materials.grassBottom,
  materials.grassSide,
  materials.grassSide
];
materials.embeddedQrBlock = [
  materials.grassSide,
  materials.grassSide,
  materials.qrTop,
  materials.grassBottom,
  materials.grassSide,
  materials.grassSide
];
materials.trunk = [cherryLogSide, cherryLogSide, cherryLogTop, cherryLogTop, cherryLogSide, cherryLogSide];
materials.trunkLight = [
  strippedCherryLogSide,
  strippedCherryLogSide,
  strippedCherryLogTop,
  strippedCherryLogTop,
  strippedCherryLogSide,
  strippedCherryLogSide
];
materials.qrDark = materials.qrTop;

// One cube is one Minecraft block. The QR is the tree crown's top projection.
const cube = new THREE.BoxGeometry(1, 1, 1);
const qrCube = new THREE.BoxGeometry(1, 1, 1);
const qrBlockMaterials = [
  materials.blossom,
  materials.blossom,
  materials.qrTop,
  materials.blossomLight,
  materials.blossom,
  materials.blossom
];
const placed = new Set();
const blockRecords = new Map();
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

function groupPart(group) {
  if (group === world.ground) return 'ground';
  if (group === world.trunk) return 'trunk';
  if (group === world.branches) return 'branch';
  return 'blossom';
}

function placeBlock(group, material, x, y, z, role = groupPart(group)) {
  const blockX = Math.round(x);
  const blockY = Math.round(y);
  const blockZ = Math.round(z);
  if (![blockX, blockY, blockZ].every(Number.isFinite)) return false;
  const key = `${blockX},${blockY},${blockZ}`;
  if (placed.has(key)) return false;
  placed.add(key);
  blockRecords.set(key, { x: blockX, y: blockY, z: blockZ, part: groupPart(group), role });
  const mesh = new THREE.Mesh(cube, material);
  mesh.position.set(blockX + 0.5, blockY + 0.5, blockZ + 0.5);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return true;
}

function placeQrBlock(group, x, y, z, role = 'qr-top') {
  const blockX = Math.round(x);
  const blockY = Math.round(y);
  const blockZ = Math.round(z);
  if (![blockX, blockY, blockZ].every(Number.isFinite)) return false;
  const key = `${blockX},${blockY},${blockZ}`;
  if (placed.has(key)) return false;
  placed.add(key);
  blockRecords.set(key, { x: blockX, y: blockY, z: blockZ, part: groupPart(group), role });
  const mesh = new THREE.Mesh(qrCube, qrBlockMaterials);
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

function qrModuleAt(worldX, worldZ, center, n) {
  const x = worldX + center;
  const z = worldZ + center;
  return { x, z, inside: x >= 0 && x < n && z >= 0 && z < n };
}

function insideQrWindowWorld(worldX, worldZ, center, n, quiet = 4) {
  return worldX >= -center - quiet && worldX < n - center + quiet && worldZ >= -center - quiet && worldZ < n - center + quiet;
}

function isDarkWorldCell(worldX, worldZ, matrix, center) {
  const cell = qrModuleAt(worldX, worldZ, center, matrix.length);
  return cell.inside && matrix[cell.z][cell.x];
}

// QR's fixed finder patterns live in three 7x7 corner windows. They are
// allowed to sit on the ground as a single block layer; the remaining QR
// modules stay in the tree crown.
function isFinderPatternCell(x, z, n) {
  const windows = [[0, 0], [n - 7, 0], [0, n - 7]];
  return windows.some(([sx, sz]) => x >= sx && x < sx + 7 && z >= sz && z < sz + 7);
}

function isFinderPatternWorldCell(worldX, worldZ, center, n) {
  const cell = qrModuleAt(worldX, worldZ, center, n);
  return cell.inside && isFinderPatternCell(cell.x, cell.z, n);
}

function isAlignmentPatternCell(x, z, n) {
  if (n < 25) return false;
  const alignmentCenter = n - 7;
  return Math.abs(x - alignmentCenter) <= 2 && Math.abs(z - alignmentCenter) <= 2;
}

function groundFeatureRole(x, z, n) {
  if (isFinderPatternCell(x, z, n)) return 'finder';
  if (isAlignmentPatternCell(x, z, n)) return 'alignment';
  return null;
}

function isGroundFeatureCell(x, z, n) {
  return Boolean(groundFeatureRole(x, z, n));
}

function smoothNoise2D(x, z, scale, seed) {
  const gx = x / scale;
  const gz = z / scale;
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const tx = gx - x0;
  const tz = gz - z0;
  const sx = tx * tx * (3 - 2 * tx);
  const sz = tz * tz * (3 - 2 * tz);
  const n00 = hash(x0, z0, seed);
  const n10 = hash(x0 + 1, z0, seed);
  const n01 = hash(x0, z0 + 1, seed);
  const n11 = hash(x0 + 1, z0 + 1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sz;
}

function canOccupyTreeColumn(worldX, worldZ, matrix, center, quiet = 4) {
  return !insideQrWindowWorld(worldX, worldZ, center, matrix.length, quiet)
    || isDarkWorldCell(worldX, worldZ, matrix, center);
}

function nearestDarkCell(matrix, center) {
  let best = { x: center, z: center, distance: Infinity };
  for (let z = 0; z < matrix.length; z++) {
    for (let x = 0; x < matrix.length; x++) {
      if (!matrix[z][x] || isFinderPatternCell(x, z, matrix.length)) continue;
      const distance = Math.abs(x - center) + Math.abs(z - center);
      if (distance < best.distance) best = { x, z, distance };
    }
  }
  return { x: best.x - center, z: best.z - center };
}

function buildTreeLegacy() {
  Object.values(world).filter((value) => value instanceof THREE.Group && value !== world.group).forEach(clearGroup);
  placed.clear();
  const matrix = state.matrix;
  const n = matrix.length;
  const center = Math.floor(n / 2);
  const quiet = 4;
  const trunkHeight = Math.max(8, Math.min(16, Math.floor(n / 4) + 4));
  const crownRise = Math.max(7, Math.min(12, Math.floor(n / 3)));
  const baseY = trunkHeight + 3;
  const heightMap = Array.from({ length: n }, () => Array(n).fill(baseY));
  let qrY = baseY;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const dx = (x - center) / Math.max(1, center);
      const dz = (z - center) / Math.max(1, center);
      const radial = Math.sqrt(dx * dx + dz * dz);
      const dome = Math.sqrt(Math.max(0, 1 - Math.min(radial, 1) ** 2));
      const organic = (hash(x, z, 73) - 0.5) * 0.8;
      const top = Math.max(baseY, Math.round(baseY + dome * Math.min(8, crownRise * 0.72) + organic * state.relief * 0.45));
      heightMap[z][x] = top;
      qrY = Math.max(qrY, top);
    }
  }
  // Keep the placement surface exactly the QR footprint: (2 * center + 1)
  // blocks wide for the odd-sized QR matrices generated by qrcode-generator.
  const groundRadius = center;
  let treeBlocks = 0;
  let qrBlocks = 0;
  let skeletonBlocks = 0;
  let blossomBlocks = 0;

  // The ground is only a neutral stage. It is not part of the QR payload.
  for (let z = -groundRadius; z <= groundRadius; z++) {
    for (let x = -groundRadius; x <= groundRadius; x++) {
      if (placeBlock(world.ground, materials.grassBlock, x, 0, z)) treeBlocks++;
    }
  }

  for (let y = 1; y <= trunkHeight; y++) {
    if (placeBlock(world.trunk, y < 3 ? materials.trunkLight : materials.trunk, 0, y, 0)) {
      treeBlocks++;
      skeletonBlocks++;
    }
  }
  const rootOffsets = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  for (const [x, z] of rootOffsets) {
    if (placeBlock(world.trunk, materials.trunkLight, x, 1, z)) {
      treeBlocks++;
      skeletonBlocks++;
    }
  }

  // The tree itself is the QR: dark modules are occupied by tree blocks,
  // while white modules and the quiet zone remain intentional air windows.
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      if (!matrix[z][x]) continue;
      if (placeBlock(world.blossoms, materials.qrDark, x - center, heightMap[z][x], z - center)) {
        treeBlocks++;
        qrBlocks++;
      }
    }
  }

  // A thin, sparse pink underside gives the QR surface a tree-like thickness.
  // Interior blocks remain empty; only visible edge/support voxels are added.
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const wx = x - center;
      const wz = z - center;
      const dx = (x - center) / Math.max(1, center);
      const dz = (z - center) / Math.max(1, center);
      const radial = Math.sqrt(dx * dx + dz * dz);
      const edge = radial > 0.68;
      const cell = qrModuleAt(wx, wz, center, n);
      const darkCell = cell.inside && matrix[cell.z][cell.x];
      const outsideWindow = !isInsideQr(x, z, center, n, quiet);
      const keep = outsideWindow ? edge || hash(x, z, 37) < 0.08 : darkCell && (edge || hash(x, z, 37) < 0.08);
      if (!keep) continue;
      const top = heightMap[z][x];
      const depth = edge ? 3 : 2;
      for (let d = 1; d <= depth; d++) {
        const material = hash(x, z, d * 43) > 0.6 ? materials.blossomLight : materials.blossom;
        if (placeBlock(world.blossoms, material, wx, top - d, wz)) {
          treeBlocks++;
          blossomBlocks++;
        }
      }
      if (hash(x + 11, z - 7, 59) > 0.76) {
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const dir = dirs[Math.floor(hash(x, z, 61) * dirs.length)];
        const nx = wx + dir[0];
        const nz = wz + dir[1];
        const neighbor = qrModuleAt(nx, nz, center, n);
        const neighborDark = neighbor.inside && matrix[neighbor.z][neighbor.x];
        if ((!isInsideQr(nx + center, nz + center, center, n, quiet) || neighborDark) && placeBlock(world.blossoms, materials.blossomLight, nx, top - 1, nz)) {
          treeBlocks++;
          blossomBlocks++;
        }
      }
    }
  }

  // Sparse branch skeleton: a handful of branches connect the trunk to the
  // underside. Branches stay below qrY, so the top projection remains exact.
  const branchCount = Math.max(3, Math.min(state.branches, Math.floor(n / 2)));
  for (let branch = 0; branch < branchCount; branch++) {
    const angle = (branch / branchCount) * Math.PI * 2 + 0.22;
    const length = Math.max(4, Math.round(n * (0.22 + hash(branch, 19) * 0.18) * state.spread));
    const startY = Math.max(2, trunkHeight - 1 - (branch % 3));
    const endX = Math.round(Math.cos(angle) * length);
    const endZ = Math.round(Math.sin(angle) * length);
    const endY = Math.max(baseY - 1, qrY - 3 - (branch % 2));
    voxelLine([0, startY, 0], [endX, endY, endZ], (x, y, z) => {
      if (placeBlock(world.branches, materials.trunk, x, y, z)) {
        treeBlocks++;
        skeletonBlocks++;
      }
    });
  }

  // Add a few pink anchor clusters only where branches meet the underside.
  for (let anchor = 0; anchor < branchCount; anchor++) {
    const angle = (anchor / branchCount) * Math.PI * 2 + 0.22;
    const length = Math.max(4, Math.round(n * (0.22 + hash(anchor, 19) * 0.18) * state.spread));
    const x = Math.round(Math.cos(angle) * length);
    const z = Math.round(Math.sin(angle) * length);
    const anchorY = Math.max(baseY, qrY - 2 - (anchor % 2));
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1]]) {
      if (placeBlock(world.blossoms, materials.blossomLight, x + dx, anchorY, z + dz)) {
        treeBlocks++;
        blossomBlocks++;
      }
    }
  }

  lastMaxY = qrY;
  $('matrix-size').textContent = `${n} x ${n}`;
  $('voxel-count').textContent = treeBlocks.toLocaleString();
  $('height-value').textContent = `${qrY} blocks`;
  $('projection-score').textContent = '100%';
  drawProjection();
  updateCameraTarget(qrY);
  const allMeshes = Object.values(world)
    .filter((value) => value instanceof THREE.Group && value !== world.group)
    .flatMap((group) => group.children);
  const nonGridMeshes = allMeshes.filter((mesh) =>
    Math.abs((mesh.position.x - 0.5) - Math.round(mesh.position.x - 0.5)) > 1e-6 ||
    Math.abs((mesh.position.y - 0.5) - Math.round(mesh.position.y - 0.5)) > 1e-6 ||
    Math.abs((mesh.position.z - 0.5) - Math.round(mesh.position.z - 0.5)) > 1e-6
  ).length;
  lastMetrics = { treeBlocks, qrBlocks, skeletonBlocks, blossomBlocks, nonGridMeshes };
  window.__treeDebug = { camera: camera.position.toArray(), view: state.view, blockCount: treeBlocks, qrY, qrCells: n * n, qrIntegrated: true, ...lastMetrics };
}

function buildTreePlateLegacy() {
  Object.values(world).filter((value) => value instanceof THREE.Group && value !== world.group).forEach(clearGroup);
  placed.clear();

  const matrix = state.matrix;
  const n = matrix.length;
  if (!n) return;
  const center = Math.floor(n / 2);
  const quiet = 4;
  const trunkHeight = Math.max(8, Math.min(16, Math.floor(n / 4) + 4));
  const crownRise = Math.max(7, Math.min(12, Math.floor(n / 3)));
  const baseY = trunkHeight + 2;
  const qrTopMap = Array.from({ length: n }, () => Array(n).fill(baseY + crownRise + 2));
  // A deeper dome makes the encoded crown read as a tree instead of a flat
  // slab. Every column still ends in exactly one QR module, so this does not
  // change the top projection.
  const surfaceRelief = Math.min(8, Math.max(3, state.relief + 3));
  let qrY = baseY + crownRise + 2;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const dx = (x - center) / Math.max(1, center);
      const dz = (z - center) / Math.max(1, center);
      const radial = Math.min(1, Math.sqrt(dx * dx + dz * dz));
      const dome = Math.sqrt(Math.max(0, 1 - radial * radial));
      const organic = (hash(x, z, 211) - 0.5) * surfaceRelief;
      const top = baseY + crownRise + 2 + Math.max(0, Math.round(dome * surfaceRelief + organic));
      qrTopMap[z][x] = top;
      if (matrix[z][x]) qrY = Math.max(qrY, top);
    }
  }
  const canopyRadius = Math.ceil(center + quiet + 3);
  // Grass only covers the n x n QR footprint; the quiet zone stays air.
  const groundRadius = center;
  const trunkCell = nearestDarkCell(matrix, center);
  let treeBlocks = 0;
  let qrBlocks = 0;
  let skeletonBlocks = 0;
  let blossomBlocks = 0;
  let groundBlocks = 0;
  let groundedCornerBlocks = 0;

  // The finder modules replace grass blocks in the same y=0 layer instead of
  // sitting one block above it. Their dark top faces are flush with the grass.
  for (let z = -groundRadius; z <= groundRadius; z++) {
    for (let x = -groundRadius; x <= groundRadius; x++) {
      const matrixX = x + center;
      const matrixZ = z + center;
      const markerRole = groundFeatureRole(matrixX, matrixZ, n);
      const embedded = Boolean(markerRole && matrix[matrixZ][matrixX]);
      const material = embedded ? materials.embeddedQrBlock : materials.grassBlock;
      const role = embedded ? markerRole : 'ground-base';
      if (placeBlock(world.ground, material, x, 0, z, role)) {
        groundBlocks++;
        if (!embedded) continue;
        groundedCornerBlocks++;
        qrBlocks++;
      }
    }
  }

  // Put the trunk under a real dark module, never under a white module or the
  // quiet zone. This keeps the central voids visible from above.
  for (let y = 1; y <= trunkHeight; y++) {
    if (placeBlock(world.trunk, y < 3 ? materials.trunkLight : materials.trunk, trunkCell.x, y, trunkCell.z)) {
      treeBlocks++;
      skeletonBlocks++;
    }
  }
  const rootOffsets = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  for (const [dx, dz] of rootOffsets) {
    const x = trunkCell.x + dx;
    const z = trunkCell.z + dz;
    if (!canOccupyTreeColumn(x, z, matrix, center, quiet)) continue;
    if (placeBlock(world.trunk, materials.trunkLight, x, 1, z)) {
      treeBlocks++;
      skeletonBlocks++;
    }
  }

  // The tree crown footprint is the QR. Dark cells receive occupied columns;
  // white cells and the four-cell quiet zone remain true air columns.
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      if (!matrix[z][x]) continue;
      if (isFinderPatternCell(x, z, n)) continue;
      if (placeQrBlock(world.blossoms, x - center, qrTopMap[z][x], z - center)) {
        treeBlocks++;
        qrBlocks++;
      }
    }
  }

  // Add a thin underside only below dark modules. The amount of support is
  // deterministic and biased toward the outer edge, where it reads as a
  // blossom canopy in the isometric view.
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      if (!matrix[z][x]) continue;
      if (isFinderPatternCell(x, z, n)) continue;
      const wx = x - center;
      const wz = z - center;
      const radial = Math.sqrt(wx * wx + wz * wz) / Math.max(1, center);
      const edge = radial > 0.72;
      const top = qrTopMap[z][x];
      // One visible underside block is enough for most modules. A few edge
      // modules get a second block so the crown keeps an organic silhouette
      // without turning into a continuous hanging wall.
      const depth = edge ? 2 : (hash(x, z, 37) < 0.20 ? 2 : 1);
      for (let d = 1; d <= depth; d++) {
        const material = hash(x, z, d * 43) > 0.6 ? materials.blossomLight : materials.blossom;
        if (placeBlock(world.blossoms, material, wx, top - d, wz)) {
          treeBlocks++;
          blossomBlocks++;
        }
      }
      if (edge && hash(x + 11, z - 7, 59) > 0.76) {
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const dir = dirs[Math.floor(hash(x, z, 61) * dirs.length)];
        const nx = wx + dir[0];
        const nz = wz + dir[1];
        const neighbor = qrModuleAt(nx, nz, center, n);
        const neighborDark = neighbor.inside && matrix[neighbor.z][neighbor.x];
        const neighborTop = neighborDark ? qrTopMap[neighbor.z][neighbor.x] : qrY - 3;
        const neighborY = Math.min(qrY - 1, neighborTop);
        const neighborMaterial = neighborDark ? materials.projectionBlossom : materials.blossomLight;
        if (canOccupyTreeColumn(nx, nz, matrix, center, quiet)
          && !isFinderPatternWorldCell(nx, nz, center, n)
          && placeBlock(world.blossoms, neighborMaterial, nx, neighborY, nz)) {
          treeBlocks++;
          blossomBlocks++;
        }
      }
    }
  }

  // Low shoulder blossoms outside the quiet zone create a rounded tree
  // silhouette without touching the scan area.
  for (let z = -canopyRadius; z <= canopyRadius; z++) {
    for (let x = -canopyRadius; x <= canopyRadius; x++) {
      if (insideQrWindowWorld(x, z, center, n, quiet)) continue;
      const radial = Math.sqrt(x * x + z * z) / Math.max(1, canopyRadius);
      if (radial > 1.05) continue;
      const dome = Math.sqrt(Math.max(0, 1 - Math.min(1, radial) ** 2));
      const top = Math.max(
        baseY + 1,
        Math.min(qrY - 3, Math.round(baseY + dome * (crownRise - 3) + (hash(x, z, 73) - 0.5) * state.relief))
      );
      const edge = radial > 0.72;
      // Keep the quiet-zone perimeter clear; the trunk and sparse branches
      // provide the silhouette outside the encoded crown.
      const density = 0;
      if (hash(x, z, 79) > density) continue;
      const depth = 1;
      for (let d = 0; d < depth; d++) {
        const y = top - d;
        if (placeBlock(world.blossoms, hash(x, y, z) > 0.55 ? materials.blossomLight : materials.blossom, x, y, z)) {
          treeBlocks++;
          blossomBlocks++;
        }
      }
    }
  }

  // Build real branches from the trunk rather than filling a QR-shaped brown
  // core. A branch may only travel through dark QR columns, so white columns
  // remain air and the top projection stays exact.
  const darkCell = (x, z) => x >= 0 && x < n && z >= 0 && z < n
    && matrix[z][x] && !isFinderPatternCell(x, z, n);
  const gridKey = (x, z) => `${x},${z}`;
  const gridFromKey = (key) => key.split(',').map(Number);
  const stepDirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1]
  ];
  const startGrid = { x: trunkCell.x + center, z: trunkCell.z + center };
  const component = [];
  const componentSeen = new Set();
  const componentQueue = [startGrid];
  componentSeen.add(gridKey(startGrid.x, startGrid.z));
  while (componentQueue.length) {
    const current = componentQueue.shift();
    component.push(current);
    for (const [dx, dz] of stepDirs) {
      const nx = current.x + dx;
      const nz = current.z + dz;
      const key = gridKey(nx, nz);
      if (!darkCell(nx, nz) || componentSeen.has(key)) continue;
      componentSeen.add(key);
      componentQueue.push({ x: nx, z: nz });
    }
  }

  const pathTo = (target, source = startGrid) => {
    const targetKey = gridKey(target.x, target.z);
    const sourceKey = gridKey(source.x, source.z);
    const previous = new Map([[sourceKey, null]]);
    const queue = [source];
    while (queue.length && !previous.has(targetKey)) {
      const current = queue.shift();
      for (const [dx, dz] of stepDirs) {
        const nx = current.x + dx;
        const nz = current.z + dz;
        const key = gridKey(nx, nz);
        if (!componentSeen.has(key) || previous.has(key)) continue;
        previous.set(key, gridKey(current.x, current.z));
        queue.push({ x: nx, z: nz });
      }
    }
    if (!previous.has(targetKey)) return [];
    const path = [];
    let cursor = targetKey;
    while (cursor) {
      const [x, z] = gridFromKey(cursor);
      path.push({ x, z });
      cursor = previous.get(cursor);
    }
    return path.reverse();
  };

  const placeConnectedBranch = (path, startY, endY) => {
    if (path.length < 2) return 0;
    let added = 0;
    let previous = [path[0].x - center, Math.round(startY), path[0].z - center];
    path.forEach((cell, index) => {
      const t = index / Math.max(1, path.length - 1);
      const target = [
        cell.x - center,
        Math.round(startY + (endY - startY) * t),
        cell.z - center
      ];
      voxelLine(previous, target, (x, y, z) => {
        if (!canOccupyTreeColumn(x, z, matrix, center, quiet)
          || isFinderPatternWorldCell(x, z, center, n)) return;
        if (placeBlock(world.branches, index < 2 ? materials.trunkLight : materials.trunk, x, y, z)) {
          treeBlocks++;
          skeletonBlocks++;
          added++;
        }
      });
      previous = target;
    });
    return added;
  };

  const branchCount = Math.max(4, Math.min(state.branches + 2, 9));
  const anchors = [];
  for (let branch = 0; branch < branchCount; branch++) {
    const targetAngle = (branch / branchCount) * Math.PI * 2 + 0.22;
    let best = null;
    let bestScore = -Infinity;
    for (const candidate of component) {
      const wx = candidate.x - center;
      const wz = candidate.z - center;
      const radius = Math.hypot(wx, wz);
      if (radius < Math.max(2, center * 0.18) || radius > center * 0.92) continue;
      if (anchors.some((anchor) => Math.hypot(anchor.x - candidate.x, anchor.z - candidate.z) < 2)) continue;
      const candidateAngle = Math.atan2(wz, wx);
      const angleDelta = Math.abs(Math.atan2(
        Math.sin(candidateAngle - targetAngle),
        Math.cos(candidateAngle - targetAngle)
      ));
      const score = radius - angleDelta * center * 2.2 + hash(candidate.x, candidate.z, branch + 101);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    if (best) anchors.push(best);
  }

  const mainBranchPaths = [];
  anchors.forEach((anchor, branch) => {
    const path = pathTo(anchor);
    if (path.length < 2) return;
    const top = qrTopMap[anchor.z][anchor.x];
    const startY = Math.max(2, trunkHeight - 2 + (branch % 2));
    const endY = Math.max(startY + 1, top - 3);
    mainBranchPaths.push({ path, startY, endY, anchor });
    placeConnectedBranch(path, startY, endY);
    if (placeBlock(world.blossoms, materials.blossomLight, anchor.x - center, top - 2, anchor.z - center)) {
      treeBlocks++;
      blossomBlocks++;
    }
  });

  // Add a few short secondary branches from the middle of the main limbs.
  // They fill the visual gap around the trunk without creating a solid QR
  // core or touching any white projection column.
  const usedSecondary = new Set(anchors.map((anchor) => gridKey(anchor.x, anchor.z)));
  mainBranchPaths.slice(0, 4).forEach((main, branch) => {
    if (main.path.length < 4) return;
    const midIndex = Math.max(1, Math.floor(main.path.length * 0.55));
    const source = main.path[midIndex];
    const sourceT = midIndex / Math.max(1, main.path.length - 1);
    const sourceY = Math.round(main.startY + (main.endY - main.startY) * sourceT);
    const mainAngle = Math.atan2(main.anchor.z - center, main.anchor.x - center);
    const sideSign = branch % 2 === 0 ? 1 : -1;
    let best = null;
    let bestScore = -Infinity;
    for (const candidate of component) {
      const candidateKey = gridKey(candidate.x, candidate.z);
      if (usedSecondary.has(candidateKey)) continue;
      const distanceFromSource = Math.hypot(candidate.x - source.x, candidate.z - source.z);
      const radius = Math.hypot(candidate.x - center, candidate.z - center);
      if (distanceFromSource < 2 || distanceFromSource > center * 0.55 || radius > center * 0.9) continue;
      const candidateAngle = Math.atan2(candidate.z - center, candidate.x - center);
      const desiredAngle = mainAngle + sideSign * 0.72;
      const angleDelta = Math.abs(Math.atan2(
        Math.sin(candidateAngle - desiredAngle),
        Math.cos(candidateAngle - desiredAngle)
      ));
      const score = distanceFromSource - angleDelta * center * 1.8 + hash(candidate.x, candidate.z, branch + 211);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    if (!best) return;
    const sidePath = pathTo(best, source);
    if (sidePath.length < 2) return;
    usedSecondary.add(gridKey(best.x, best.z));
    const top = qrTopMap[best.z][best.x];
    const endY = Math.max(sourceY + 1, top - 4);
    placeConnectedBranch(sidePath, sourceY, endY);
    if (placeBlock(world.blossoms, materials.blossomLight, best.x - center, top - 2, best.z - center)) {
      treeBlocks++;
      blossomBlocks++;
    }
  });

  let whiteColumnOcclusions = 0;
  for (let z = -center; z < n - center; z++) {
    for (let x = -center; x < n - center; x++) {
      if (isDarkWorldCell(x, z, matrix, center)) continue;
      for (let y = 1; y <= qrY; y++) {
        if (placed.has(`${x},${y},${z}`)) {
          whiteColumnOcclusions++;
          break;
        }
      }
    }
  }

  lastMaxY = qrY;
  $('matrix-size').textContent = `${n} x ${n}`;
  $('voxel-count').textContent = treeBlocks.toLocaleString();
  $('height-value').textContent = `${qrY} blocks`;
  $('projection-score').textContent = whiteColumnOcclusions === 0 ? '100%' : `${Math.max(0, 100 - whiteColumnOcclusions)}%`;
  drawProjection();
  updateCameraTarget(qrY);
  const allMeshes = Object.values(world)
    .filter((value) => value instanceof THREE.Group && value !== world.group)
    .flatMap((group) => group.children);
  const nonGridMeshes = allMeshes.filter((mesh) =>
    Math.abs((mesh.position.x - 0.5) - Math.round(mesh.position.x - 0.5)) > 1e-6 ||
    Math.abs((mesh.position.y - 0.5) - Math.round(mesh.position.y - 0.5)) > 1e-6 ||
    Math.abs((mesh.position.z - 0.5) - Math.round(mesh.position.z - 0.5)) > 1e-6
  ).length;
  const sceneBlocks = treeBlocks + groundBlocks;
  lastMetrics = { treeBlocks, groundBlocks, sceneBlocks, qrBlocks, groundedCornerBlocks, skeletonBlocks, blossomBlocks, nonGridMeshes, whiteColumnOcclusions };
  window.__treeDebug = {
    camera: camera.position.toArray(),
    view: state.view,
    blockCount: treeBlocks,
    qrY,
    topPlaneY: qrY,
    qrCells: n * n,
    qrIntegrated: true,
    ...lastMetrics
  };
}

const CARDINAL_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const FACE_DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

function cellKey(x, z) {
  return `${x},${z}`;
}

function voxelKey(x, y, z) {
  return `${x},${y},${z}`;
}

function findDarkComponents(matrix) {
  const n = matrix.length;
  const seen = new Set();
  const components = [];
  const eligible = (x, z) => x >= 0 && x < n && z >= 0 && z < n
    && matrix[z][x] && !isGroundFeatureCell(x, z, n);
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const start = cellKey(x, z);
      if (!eligible(x, z) || seen.has(start)) continue;
      const queue = [{ x, z }];
      const cells = [];
      seen.add(start);
      while (queue.length) {
        const current = queue.shift();
        cells.push(current);
        for (const [dx, dz] of CARDINAL_DIRS) {
          const nx = current.x + dx;
          const nz = current.z + dz;
          const key = cellKey(nx, nz);
          if (!eligible(nx, nz) || seen.has(key)) continue;
          seen.add(key);
          queue.push({ x: nx, z: nz });
        }
      }
      components.push(cells);
    }
  }
  return components;
}

function chooseTrunkSite(matrix, center) {
  const n = matrix.length;
  const components = findDarkComponents(matrix);
  const centralRadius = Math.max(4, Math.ceil(center * 0.32));
  const allCandidates = [];
  for (const cells of components) {
    const componentSet = new Set(cells.map(({ x, z }) => cellKey(x, z)));
    for (const cell of cells) allCandidates.push({ cells, componentSet, cell, distance: Math.hypot(cell.x - center, cell.z - center) });
  }
  const centralCandidates = allCandidates.filter((candidate) => candidate.distance <= centralRadius && candidate.cells.length >= 8);
  const candidatePool = centralCandidates.length
    ? centralCandidates
    : allCandidates.filter((candidate) => candidate.distance <= centralRadius);
  let best = null;
  const pool = candidatePool.length ? candidatePool : allCandidates;
  for (const candidate of pool) {
    const { cells, componentSet, cell, distance } = candidate;
    let degree = 0;
    for (const [dx, dz] of CARDINAL_DIRS) if (componentSet.has(cellKey(cell.x + dx, cell.z + dz))) degree++;
    let localDark = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cell.x + dx;
        const nz = cell.z + dz;
        if (nx >= 0 && nx < n && nz >= 0 && nz < n && matrix[nz][nx] && !isGroundFeatureCell(nx, nz, n)) localDark++;
      }
    }
    const sectors = new Set();
    let maxRadius = 0;
    for (const other of cells) {
      const radius = Math.hypot(other.x - cell.x, other.z - cell.z);
      maxRadius = Math.max(maxRadius, radius);
      if (radius < 2.5) continue;
      const angle = Math.atan2(other.z - cell.z, other.x - cell.x);
      sectors.add(Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 8) % 8);
    }
    const sizeBonus = Math.log2(cells.length + 1) * 5 + Math.min(8, cells.length * 0.18);
    const score = sizeBonus + degree * 5.4 + localDark * 1.1 + sectors.size * 2.4 + Math.min(8, maxRadius * 0.22)
      - distance * (candidatePool.length ? 3.5 : 1.4);
    if (!best || score > best.score) best = { root: cell, component: cells, componentSet, score };
  }
  if (best) return best;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      if (matrix[z][x] && !isGroundFeatureCell(x, z, n)) {
        const root = { x, z };
        return { root, component: [root], componentSet: new Set([cellKey(x, z)]), score: 0 };
      }
    }
  }
  return { root: { x: center, z: center }, component: [], componentSet: new Set(), score: 0 };
}

function planBranchPath(start, desiredAngle, maxLength, allowedSet, blockedColumns, root) {
  const startKey = cellKey(start.x, start.z);
  const states = [{ path: [start], heading: null, corrections: 0, score: 0 }];
  let beam = states;
  let best = states[0];
  const rootRadius = (cell) => Math.hypot(cell.x - root.x, cell.z - root.z);
  const rank = (state) => {
    const end = state.path[state.path.length - 1];
    const endpointAngle = Math.atan2(end.z - root.z, end.x - root.x);
    return state.path.length * 5 + state.score + Math.cos(endpointAngle - desiredAngle) * 5;
  };
  for (let step = 0; step < maxLength; step++) {
    const expanded = [];
    for (const state of beam) {
      const current = state.path[state.path.length - 1];
      const currentRadius = rootRadius(current);
      for (const [dx, dz] of CARDINAL_DIRS) {
        const next = { x: current.x + dx, z: current.z + dz };
        const nextKey = cellKey(next.x, next.z);
        if (!allowedSet.has(nextKey) || nextKey === startKey || state.path.some((cell) => cell.x === next.x && cell.z === next.z)) continue;
        if (blockedColumns.has(nextKey)) continue;
        const nextRadius = rootRadius(next);
        const inward = nextRadius + 0.2 < currentRadius;
        const corrections = state.corrections + (inward ? 1 : 0);
        if (corrections > 1) continue;
        const angle = Math.atan2(dz, dx);
        const directionContinuity = state.heading == null ? 0 : Math.cos(angle - state.heading);
        const directionalFit = Math.cos(angle - desiredAngle);
        let outwardDegree = 0;
        for (const [odx, odz] of CARDINAL_DIRS) {
          const candidateKey = cellKey(next.x + odx, next.z + odz);
          if (allowedSet.has(candidateKey) && !blockedColumns.has(candidateKey)) outwardDegree++;
        }
        const score = state.score
          + directionalFit * 6.2
          + directionContinuity * 1.45
          + Math.max(-1, nextRadius - currentRadius) * 0.7
          + outwardDegree * 0.22
          - (inward ? 3.5 : 0);
        expanded.push({ path: [...state.path, next], heading: angle, corrections, score });
      }
    }
    if (!expanded.length) break;
    expanded.sort((a, b) => rank(b) - rank(a));
    const deduped = [];
    const seen = new Set();
    for (const state of expanded) {
      const end = state.path[state.path.length - 1];
      const key = `${cellKey(end.x, end.z)}:${state.corrections}`;
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(state);
      if (deduped.length >= 28) break;
    }
    beam = deduped;
    const candidate = beam[0];
    if (!best || rank(candidate) > rank(best)) best = candidate;
  }
  return best.path;
}

function auditTree(matrix, center, quiet, qrTopMap) {
  const n = matrix.length;
  const columns = new Map();
  const groundMarkerColumns = new Map();
  const records = [...blockRecords.values()];
  for (const record of records) {
    const key = cellKey(record.x, record.z);
    if (record.y === 0 && (record.role === 'finder' || record.role === 'alignment')) {
      if (!groundMarkerColumns.has(key)) groundMarkerColumns.set(key, []);
      groundMarkerColumns.get(key).push(record);
      continue;
    }
    if (record.y < 1) continue;
    if (!columns.has(key)) columns.set(key, []);
    columns.get(key).push(record);
  }
  for (const values of columns.values()) values.sort((a, b) => a.y - b.y);
  for (const values of groundMarkerColumns.values()) values.sort((a, b) => a.y - b.y);
  const columnAt = (x, z) => columns.get(cellKey(x, z)) || [];
  const groundMarkerColumnAt = (x, z) => groundMarkerColumns.get(cellKey(x, z)) || [];
  const projectionColumnAt = (x, z) => [...groundMarkerColumnAt(x, z), ...columnAt(x, z)].sort((a, b) => a.y - b.y);
  const treeRecords = records.filter((record) => record.y >= 1);
  const embeddedGroundQrRecords = records.filter((record) => record.y === 0 && (record.role === 'finder' || record.role === 'alignment'));
  let darkMissing = 0;
  let darkTopRoleMismatch = 0;
  let whiteColumnOccupied = 0;
  let quietZoneOccupied = 0;
  let projectionMismatch = 0;
  let finderWrong = 0;
  let alignmentWrong = 0;
  let groundedFinderDark = 0;
  let groundedAlignmentDark = 0;
  const darkTopMismatchCells = [];
  const inside = (x, z) => x >= -center && x < n - center && z >= -center && z < n - center;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const wx = x - center;
      const wz = z - center;
      const dark = matrix[z][x];
      const markerRole = groundFeatureRole(x, z, n);
      const projectionValues = projectionColumnAt(wx, wz);
      if (dark) {
        if (!projectionValues.length) darkMissing++;
        else {
          const top = projectionValues[projectionValues.length - 1];
          const expectedRole = markerRole || 'qr-top';
          if (top.role !== expectedRole) {
            darkTopRoleMismatch++;
            darkTopMismatchCells.push({ x, z, wx, wz, topY: top.y, topRole: top.role, expectedRole, qrY: qrTopMap[z][x] });
          }
          if (markerRole) {
            const valid = top.y === 0 && top.role === markerRole && projectionValues.length === 1;
            if (!valid) {
              if (markerRole === 'finder') finderWrong++;
              else alignmentWrong++;
            } else if (markerRole === 'finder') groundedFinderDark++;
            else groundedAlignmentDark++;
          }
        }
      } else if (projectionValues.length) {
        whiteColumnOccupied++;
      }
    }
  }
  for (let z = -center - quiet; z < n - center + quiet; z++) {
    for (let x = -center - quiet; x < n - center + quiet; x++) {
      if (inside(x, z) || !projectionColumnAt(x, z).length) continue;
      quietZoneOccupied++;
    }
  }
  const expectedEmbeddedGroundQrBlocks = 99 + (n >= 25 ? 17 : 0);
  const embeddedGroundQrCountMismatch = embeddedGroundQrRecords.length === expectedEmbeddedGroundQrBlocks ? 0 : 1;
  projectionMismatch = darkMissing + darkTopRoleMismatch + whiteColumnOccupied + quietZoneOccupied
    + finderWrong + alignmentWrong + embeddedGroundQrCountMismatch;

  const wood = treeRecords.filter((record) => record.part === 'trunk' || record.part === 'branch');
  const woodKeys = new Set(wood.map((record) => voxelKey(record.x, record.y, record.z)));
  let woodComponents = 0;
  let largestWoodComponent = 0;
  const visitedWood = new Set();
  for (const key of woodKeys) {
    if (visitedWood.has(key)) continue;
    woodComponents++;
    const queue = [key];
    visitedWood.add(key);
    let size = 0;
    while (queue.length) {
      const current = queue.shift();
      size++;
      const [x, y, z] = current.split(',').map(Number);
      for (const [dx, dy, dz] of FACE_DIRS) {
        const neighbor = voxelKey(x + dx, y + dy, z + dz);
        if (woodKeys.has(neighbor) && !visitedWood.has(neighbor)) {
          visitedWood.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    largestWoodComponent = Math.max(largestWoodComponent, size);
  }
  let woodEdges = 0;
  for (const record of wood) {
    for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      if (woodKeys.has(voxelKey(record.x + dx, record.y + dy, record.z + dz))) woodEdges++;
    }
  }
  const woodCycleRank = woodKeys.size ? woodEdges - woodKeys.size + woodComponents : 0;
  const allMeshes = Object.values(world)
    .filter((value) => value instanceof THREE.Group && value !== world.group)
    .flatMap((group) => group.children);
  const nonIntegerOrigins = allMeshes.filter((mesh) =>
    Math.abs((mesh.position.x - 0.5) - Math.round(mesh.position.x - 0.5)) > 1e-6
    || Math.abs((mesh.position.y - 0.5) - Math.round(mesh.position.y - 0.5)) > 1e-6
    || Math.abs((mesh.position.z - 0.5) - Math.round(mesh.position.z - 0.5)) > 1e-6
  ).length;
  const nonUnitGeometry = allMeshes.filter((mesh) => {
    const parameters = mesh.geometry?.parameters || {};
    return Math.abs((parameters.width ?? 1) - 1) > 1e-6
      || Math.abs((parameters.height ?? 1) - 1) > 1e-6
      || Math.abs((parameters.depth ?? 1) - 1) > 1e-6;
  }).length;
  const nonUnitScale = allMeshes.filter((mesh) => mesh.scale.x !== 1 || mesh.scale.y !== 1 || mesh.scale.z !== 1).length;
  const rotatedBlocks = allMeshes.filter((mesh) => mesh.rotation.x !== 0 || mesh.rotation.y !== 0 || mesh.rotation.z !== 0).length;
  const branchBlocks = wood.filter((record) => record.part === 'branch').length;
  const projectionOk = projectionMismatch === 0;
  const geometryOk = nonIntegerOrigins === 0 && nonUnitGeometry === 0 && nonUnitScale === 0 && rotatedBlocks === 0;
  const woodOk = woodKeys.size > 0 && woodComponents === 1;
  const structureOk = woodOk && woodCycleRank === 0 && branchBlocks >= Math.max(8, Math.round(n * 0.55));
  const audit = {
    version: 2,
    ok: projectionOk && geometryOk && structureOk,
    projectionOk,
    geometryOk,
    woodOk,
    structureOk,
    matrixSize: n,
    darkMissing,
    darkTopRoleMismatch,
    whiteColumnOccupied,
    quietZoneOccupied,
    projectionMismatch,
    finderWrong,
    alignmentWrong,
    groundedFinderDark,
    groundedAlignmentDark,
    expectedFinderDark: 99,
    expectedAlignmentDark: n >= 25 ? 17 : 0,
    expectedEmbeddedGroundQrBlocks,
    embeddedGroundQrCountMismatch,
    woodBlocks: woodKeys.size,
    branchBlocks,
    woodComponents,
    largestWoodComponent,
    woodEdges,
    woodCycleRank,
    nonIntegerOrigins,
    nonUnitGeometry,
    nonUnitScale,
    rotatedBlocks,
    treeBlocks: treeRecords.length + embeddedGroundQrRecords.length,
    groundBlocks: records.filter((record) => record.y === 0).length,
    embeddedGroundQrBlocks: embeddedGroundQrRecords.length,
    blossomBlocks: treeRecords.filter((record) => record.part === 'blossom' && record.role !== 'qr-top').length,
    qrBlocks: records.filter((record) => record.role === 'qr-top' || record.role === 'finder' || record.role === 'alignment').length,
    qrTopY: Math.max(...qrTopMap.flat()),
    qrDarkCells: matrix.flat().filter(Boolean).length
  };
  audit.darkTopMismatchCells = darkTopMismatchCells;
  return audit;
}

function buildTree() {
  Object.values(world).filter((value) => value instanceof THREE.Group && value !== world.group).forEach(clearGroup);
  placed.clear();
  blockRecords.clear();

  const matrix = state.matrix;
  const n = matrix.length;
  if (!n) return;
  const center = Math.floor(n / 2);
  const quiet = 4;
  const trunkHeight = Math.max(10, Math.min(22, Math.round(n * 0.23) + 5));
  const shoulderRise = Math.max(6, Math.min(11, Math.round(n * 0.08) + 4));
  const crownShoulder = trunkHeight + shoulderRise;
  const peakRise = Math.max(4, Math.min(14, Math.round((n * 0.11 + 1.5 + state.relief * 0.65) * state.spread)));
  const qrTopMap = Array.from({ length: n }, () => Array(n).fill(crownShoulder));
  let qrY = crownShoulder;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const dx = (x - center) / Math.max(1, center);
      const dz = (z - center) / Math.max(1, center);
      const radial = Math.min(1.35, Math.hypot(dx, dz));
      const dome = Math.pow(Math.max(0, 1 - radial), 0.7);
      const lobe = (smoothNoise2D(x + 7, z - 11, 5.5, 211) - 0.5) * 1.6;
      const ripple = (smoothNoise2D(x - 19, z + 5, 9, 223) - 0.5) * 0.8;
      const edgeLift = radial > 0.55 ? Math.round((radial - 0.55) * 2.4) : 0;
      const top = Math.max(trunkHeight + 5, crownShoulder + Math.round(dome * peakRise + lobe + ripple) + edgeLift);
      qrTopMap[z][x] = top;
      if (matrix[z][x] && !isGroundFeatureCell(x, z, n)) qrY = Math.max(qrY, top);
    }
  }

  const canopyRadius = center + quiet + 4;
  // Grass only covers the n x n QR footprint; the quiet zone stays air.
  const groundRadius = center;
  for (let z = -groundRadius; z <= groundRadius; z++) {
    for (let x = -groundRadius; x <= groundRadius; x++) {
      const matrixX = x + center;
      const matrixZ = z + center;
      const markerRole = groundFeatureRole(matrixX, matrixZ, n);
      const embedded = Boolean(markerRole && matrix[matrixZ][matrixX]);
      placeBlock(
        world.ground,
        embedded ? materials.embeddedQrBlock : materials.grassBlock,
        x,
        0,
        z,
        embedded ? markerRole : 'ground-base'
      );
    }
  }

  const site = chooseTrunkSite(matrix, center);
  const root = site.root;
  const allowedSet = site.componentSet;
  const skeletonKeys = new Set();
  const skeletonColumns = new Set();
  const skeletonMeta = new Map();
  const branchPaths = [];

  function skeletonNeighbors(x, y, z) {
    const neighbors = [];
    for (const [dx, dy, dz] of FACE_DIRS) {
      const key = voxelKey(x + dx, y + dy, z + dz);
      if (skeletonKeys.has(key)) neighbors.push(key);
    }
    return neighbors;
  }

  function addSkeleton(gridX, gridZ, y, parentKey, role = 'branch') {
    const grid = cellKey(gridX, gridZ);
    if (!allowedSet.has(grid)) return null;
    if (y > qrTopMap[gridZ][gridX] - 2) return null;
    const x = gridX - center;
    const z = gridZ - center;
    const key = voxelKey(x, y, z);
    if (skeletonKeys.has(key)) return key;
    const neighbors = skeletonNeighbors(x, y, z);
    if (parentKey == null) {
      if (skeletonKeys.size) return null;
    } else if (neighbors.length !== 1 || neighbors[0] !== parentKey) {
      return null;
    }
    const group = role === 'trunk' || role === 'root' ? world.trunk : world.branches;
    const material = role === 'root' ? materials.trunkLight : materials.trunk;
    if (!placeBlock(group, material, x, y, z, role)) return null;
    skeletonKeys.add(key);
    skeletonColumns.add(grid);
    skeletonMeta.set(key, { gridX, gridZ, y, role, parentKey });
    return key;
  }

  const trunkAtY = new Map();
  let trunkCell = { ...root };
  let trunkKey = addSkeleton(trunkCell.x, trunkCell.z, 1, null, 'trunk');
  if (!trunkKey) return;
  trunkAtY.set(1, { cell: { ...trunkCell }, key: trunkKey, y: 1 });
  const leaderTop = Math.min(crownShoulder - 2, trunkHeight + Math.max(6, Math.round(n * 0.13)));
  const driftLevels = new Set([
    Math.max(4, Math.round(trunkHeight * 0.52)),
    Math.min(leaderTop - 2, Math.round(trunkHeight * 0.84) + 1)
  ]);
  for (let y = 2; y <= leaderTop; y++) {
    const nextVertical = addSkeleton(trunkCell.x, trunkCell.z, y, trunkKey, 'trunk');
    if (!nextVertical) break;
    trunkKey = nextVertical;
    trunkAtY.set(y, { cell: { ...trunkCell }, key: trunkKey, y });
    if (!driftLevels.has(y)) continue;
    const candidates = CARDINAL_DIRS
      .map(([dx, dz]) => ({ x: trunkCell.x + dx, z: trunkCell.z + dz }))
      .filter((candidate) => allowedSet.has(cellKey(candidate.x, candidate.z)) && !skeletonColumns.has(cellKey(candidate.x, candidate.z)))
      .sort((a, b) => {
        const score = (candidate) => {
          let degree = 0;
          for (const [dx, dz] of CARDINAL_DIRS) if (allowedSet.has(cellKey(candidate.x + dx, candidate.z + dz))) degree++;
          return Math.hypot(candidate.x - center, candidate.z - center) * 0.2 + degree + hash(candidate.x, candidate.z, y);
        };
        return score(b) - score(a);
      });
    for (const candidate of candidates) {
      const driftKey = addSkeleton(candidate.x, candidate.z, y, trunkKey, 'trunk');
      if (!driftKey) continue;
      trunkCell = candidate;
      trunkKey = driftKey;
      trunkAtY.set(y, { cell: { ...trunkCell }, key: trunkKey, y });
      break;
    }
  }

  function growBranch(startInfo, angle, maxLength, slope, tier) {
    const path = planBranchPath(startInfo.cell, angle, maxLength, allowedSet, skeletonColumns, root);
    if (path.length < 2) return null;
    let parentKey = startInfo.key;
    let currentY = startInfo.y;
    let riseError = hash(startInfo.cell.x, startInfo.cell.z, Math.round(angle * 1000) + tier) * 0.35;
    const nodes = [{ cell: { ...startInfo.cell }, key: parentKey, y: currentY }];
    for (let index = 1; index < path.length; index++) {
      const cell = path[index];
      const horizontal = addSkeleton(cell.x, cell.z, currentY, parentKey, tier === 1 ? 'leader' : 'branch');
      if (!horizontal) break;
      parentKey = horizontal;
      nodes.push({ cell: { ...cell }, key: parentKey, y: currentY });
      riseError += slope;
      if (riseError >= 1 && currentY + 1 <= qrTopMap[cell.z][cell.x] - 2) {
        const up = addSkeleton(cell.x, cell.z, currentY + 1, parentKey, tier === 1 ? 'leader' : 'branch');
        if (up) {
          currentY++;
          parentKey = up;
          nodes[nodes.length - 1] = { cell: { ...cell }, key: parentKey, y: currentY };
          riseError -= 1;
        }
      }
    }
    if (nodes.length < 2) return null;
    const endpoint = nodes[nodes.length - 1];
    const terminalRise = tier === 1 ? Math.max(6, Math.round(n * 0.13)) : tier === 2 ? Math.max(4, Math.round(n * 0.08)) : 3;
    const terminalTop = Math.min(qrTopMap[endpoint.cell.z][endpoint.cell.x] - 2, endpoint.y + terminalRise);
    while (currentY < terminalTop) {
      const up = addSkeleton(endpoint.cell.x, endpoint.cell.z, currentY + 1, parentKey, tier === 1 ? 'leader' : 'branch');
      if (!up) break;
      currentY++;
      parentKey = up;
      nodes.push({ cell: { ...endpoint.cell }, key: parentKey, y: currentY });
    }
    const result = { nodes, angle, tier };
    branchPaths.push(result);
    return result;
  }

  const primaryCount = Math.max(4, Math.min(7, Math.round(state.branches * 0.58) + 1));
  const angleOffset = hash(n, state.branches, state.relief) * Math.PI * 2;
  const attachMin = Math.max(5, trunkHeight - 3);
  const attachMax = Math.max(attachMin, leaderTop - 1);
  const usedAttach = new Map();
  for (let branch = 0; branch < primaryCount; branch++) {
    const desiredAngle = angleOffset + branch * 2.399963 + (hash(branch, n, 17) - 0.5) * 0.42;
    const nominalY = Math.round(attachMin + (attachMax - attachMin) * ((branch * 0.63) % 1));
    const attachCandidates = [nominalY, nominalY - 1, nominalY + 1, attachMin, attachMax]
      .filter((value, index, values) => value >= 2 && value <= attachMax && values.indexOf(value) === index)
      .sort((a, b) => (usedAttach.get(a) || 0) - (usedAttach.get(b) || 0));
    const angleCandidates = [desiredAngle, desiredAngle + 0.48, desiredAngle - 0.48, desiredAngle + 1.0, desiredAngle - 1.0];
    let made = null;
    for (const attachY of attachCandidates) {
      const start = trunkAtY.get(attachY);
      if (!start) continue;
      for (const angle of angleCandidates) {
        const trial = growBranch(start, angle, Math.max(4, Math.min(20, Math.round((n * 0.23 + 2 + hash(branch, 29) * 3) * state.spread))), 0.58 + (branch < 2 ? 0.2 : 0), branch < 2 ? 1 : 2);
        if (trial) {
          usedAttach.set(attachY, (usedAttach.get(attachY) || 0) + 1);
          made = trial;
          break;
        }
      }
      if (made) break;
    }
  }

  const secondaryCount = Math.min(branchPaths.length * 2, Math.max(4, Math.floor(state.branches * 0.9)));
  const primaryPaths = [...branchPaths];
  for (let index = 0; index < secondaryCount; index++) {
    const main = primaryPaths[index % Math.max(1, primaryPaths.length)];
    if (!main || main.nodes.length < 4) continue;
    const sourceIndex = Math.max(1, Math.min(main.nodes.length - 2, Math.round(main.nodes.length * (0.55 + hash(index, 41) * 0.18))));
    const source = main.nodes[sourceIndex];
    const side = index % 2 === 0 ? 1 : -1;
    const angle = main.angle + side * (0.72 + hash(index, 43) * 0.32);
    growBranch(source, angle, Math.max(2, Math.min(5, Math.round(3 + hash(index, 47) * 2))), 0.38, index < 3 ? 1 : 3);
  }

  // Deliberate near-trunk forks keep the middle legible from the side. They
  // use two horizontal dark cells before rising, so the upward step cannot
  // form a ladder against the central trunk.
  const forkLevels = [trunkHeight - 2, trunkHeight, trunkHeight + 2, leaderTop - 1];
  for (let index = 0; index < forkLevels.length; index++) {
    const source = trunkAtY.get(forkLevels[index]);
    if (!source) continue;
    const directions = CARDINAL_DIRS
      .map(([dx, dz]) => ({ dx, dz, angle: Math.atan2(dz, dx) }))
      .sort((a, b) => Math.cos(a.angle - (angleOffset + index * 1.7)) - Math.cos(b.angle - (angleOffset + index * 1.7)));
    let madeFork = false;
    for (const direction of directions) {
      const firstCell = { x: source.cell.x + direction.dx, z: source.cell.z + direction.dz };
      if (!allowedSet.has(cellKey(firstCell.x, firstCell.z))) continue;
      const first = addSkeleton(firstCell.x, firstCell.z, source.y, source.key, 'leader');
      if (!first) continue;
      const turnDirections = [
        direction,
        ...CARDINAL_DIRS
          .filter(([dx, dz]) => dx !== -direction.dx || dz !== -direction.dz)
          .map(([dx, dz]) => ({ dx, dz, angle: Math.atan2(dz, dx) }))
          .sort((a, b) => Math.abs(Math.atan2(a.dz, a.dx) - direction.angle) - Math.abs(Math.atan2(b.dz, b.dx) - direction.angle))
      ];
      let second = null;
      let secondCell = null;
      for (const turn of turnDirections) {
        const candidate = { x: firstCell.x + turn.dx, z: firstCell.z + turn.dz };
        if (!allowedSet.has(cellKey(candidate.x, candidate.z))) continue;
        const placedSecond = addSkeleton(candidate.x, candidate.z, source.y, first, 'leader');
        if (!placedSecond) continue;
        second = placedSecond;
        secondCell = candidate;
        break;
      }
      if (!second) continue;
      let forkKey = second;
      let forkY = source.y;
      const forkTop = Math.min(qrTopMap[secondCell.z][secondCell.x] - 2, forkY + 4);
      while (forkY < forkTop) {
        const up = addSkeleton(secondCell.x, secondCell.z, forkY + 1, forkKey, 'leader');
        if (!up) break;
        forkKey = up;
        forkY++;
      }
      madeFork = true;
      break;
    }
    if (madeFork) continue;
  }

  // Short cardinal roots make the base read as a real trunk without creating
  // a second QR plane. They are added last so they do not steal branch paths.
  const rootBase = trunkAtY.get(1);
  const rootCandidates = CARDINAL_DIRS
    .map(([dx, dz]) => ({ x: root.x + dx, z: root.z + dz }))
    .filter((candidate) => allowedSet.has(cellKey(candidate.x, candidate.z)))
    .sort((a, b) => hash(a.x, a.z, 61) - hash(b.x, b.z, 61));
  for (const candidate of rootCandidates.slice(0, 3)) {
    const first = addSkeleton(candidate.x, candidate.z, 1, rootBase.key, 'root');
    if (!first) continue;
    const secondCandidates = CARDINAL_DIRS
      .map(([dx, dz]) => ({ x: candidate.x + dx, z: candidate.z + dz }))
      .filter((next) => allowedSet.has(cellKey(next.x, next.z)) && !skeletonColumns.has(cellKey(next.x, next.z)));
    if (secondCandidates[0]) addSkeleton(secondCandidates[0].x, secondCandidates[0].z, 1, first, 'root');
  }

  // Finder and alignment modules are already embedded flush in the y=0 grass
  // layer. All remaining dark modules become the crown's exact top layer.
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      if (!matrix[z][x] || isGroundFeatureCell(x, z, n)) continue;
      placeQrBlock(world.blossoms, x - center, qrTopMap[z][x], z - center, 'qr-top');
    }
  }

  const tipsByColumn = new Map();
  for (const branch of branchPaths) {
    const tip = branch.nodes[branch.nodes.length - 1];
    tipsByColumn.set(cellKey(tip.cell.x, tip.cell.z), tip);
  }
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      if (!matrix[z][x] || isGroundFeatureCell(x, z, n)) continue;
      const wx = x - center;
      const wz = z - center;
      const top = qrTopMap[z][x];
      const tip = tipsByColumn.get(cellKey(x, z));
      const clusterBand = hash(Math.floor((x + 1) / 3), Math.floor((z + 2) / 3), 503);
      const fine = hash(x, z, 509);
      const clusterValue = clusterBand * 0.72 + fine * 0.28;
      const radial = Math.hypot(wx, wz) / Math.max(1, center);
      const centralLobe = smoothNoise2D(x + 13, z - 17, 4.5, 547);
      let depth = 0;
      if (clusterValue > 0.975) depth = 3;
      else if (clusterValue > 0.88) depth = 2;
      else if (clusterValue > 0.63) depth = 1;
      let darkNeighbors = 0;
      for (const [dx, dz] of CARDINAL_DIRS) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx >= 0 && nx < n && nz >= 0 && nz < n && matrix[nz][nx]) darkNeighbors++;
      }
      if (darkNeighbors < 4 && clusterValue > 0.78 && fine > 0.68) depth = Math.max(depth, 2);
      if (radial < 0.5 && centralLobe > 0.62) depth = Math.max(depth, centralLobe > 0.8 ? 3 : 2);
      if (tip) depth = Math.max(depth, Math.min(4, Math.max(0, top - tip.y - 1)));
      for (let d = 1; d <= depth; d++) {
        const y = top - d;
        if (y <= 0) continue;
        const material = hash(x, z, d * 71) > 0.58 ? materials.blossomLight : materials.blossom;
        placeBlock(world.blossoms, material, wx, y, wz, darkNeighbors < 4 ? 'droop' : 'cluster');
      }
    }
  }

  lastMaxY = qrY;
  lastMetrics = auditTree(matrix, center, quiet, qrTopMap);
  lastMetrics.root = { x: root.x - center, z: root.z - center, componentSize: site.component.length };
  lastMetrics.primaryBranches = primaryPaths.length;
  lastMetrics.branchPaths = branchPaths.length;
  lastMetrics.branchPathLengths = branchPaths.map((path) => path.nodes.length);
  lastMetrics.rootDegree = CARDINAL_DIRS.filter(([dx, dz]) => allowedSet.has(cellKey(root.x + dx, root.z + dz))).length;
  lastMetrics.qrY = qrY;
  lastMetrics.spread = state.spread;
  lastMetrics.relief = state.relief;
  drawProjection();
  updateCameraTarget(qrY);
  $('matrix-size').textContent = `${n} x ${n}`;
  $('voxel-count').textContent = lastMetrics.treeBlocks.toLocaleString();
  $('height-value').textContent = `${qrY} blocks`;
  const errorCount = lastMetrics.projectionMismatch + lastMetrics.nonIntegerOrigins + lastMetrics.nonUnitGeometry + lastMetrics.nonUnitScale + lastMetrics.rotatedBlocks;
  $('projection-score').textContent = errorCount === 0 ? '100%' : 'FAIL';
  document.documentElement.dataset.treeAudit = JSON.stringify(lastMetrics);
  sceneCanvas.dataset.treeAudit = JSON.stringify(lastMetrics);
  window.__treeDebug = { ...lastMetrics, camera: camera.position.toArray(), view: state.view, qrIntegrated: true };
  window.__treeTest = {
    getAudit: () => ({ ...lastMetrics }),
    generate: (url) => { $('url').value = url; regenerate(); return { ...lastMetrics }; },
    scan: () => testSceneScan()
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
  $('projection-detail').textContent = `${n} x ${n} / tree QR / ${lastMetrics.projectionOk ? '100%' : 'FAIL'}`;
}

const scanCanvasBuffer = document.createElement('canvas');
const scanContext = scanCanvasBuffer.getContext('2d', { willReadFrequently: true });
function boxBlurRed(pixels, width, height, radius) {
  const horizontal = new Float32Array(width * height);
  const output = new Uint8ClampedArray(width * height);
  const diameter = radius * 2 + 1;

  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let offset = -radius; offset <= radius; offset++) {
      const x = Math.max(0, Math.min(width - 1, offset));
      sum += pixels[(y * width + x) * 4];
    }
    for (let x = 0; x < width; x++) {
      horizontal[y * width + x] = sum / diameter;
      const leavingX = Math.max(0, x - radius);
      const enteringX = Math.min(width - 1, x + radius + 1);
      sum += pixels[(y * width + enteringX) * 4] - pixels[(y * width + leavingX) * 4];
    }
  }

  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let offset = -radius; offset <= radius; offset++) {
      const y = Math.max(0, Math.min(height - 1, offset));
      sum += horizontal[y * width + x];
    }
    for (let y = 0; y < height; y++) {
      output[y * width + x] = Math.round(sum / diameter);
      const leavingY = Math.max(0, y - radius);
      const enteringY = Math.min(height - 1, y + radius + 1);
      sum += horizontal[enteringY * width + x] - horizontal[leavingY * width + x];
    }
  }
  return output;
}

function scanCanvas(sourceCanvas, crop = null) {
  if (!sourceCanvas?.width || !sourceCanvas?.height || !scanContext || typeof window.jsQR !== 'function') return null;
  const sx = crop?.x ?? 0;
  const sy = crop?.y ?? 0;
  const sw = crop?.width ?? sourceCanvas.width;
  const sh = crop?.height ?? sourceCanvas.height;
  const scales = [1, 0.75, 0.5, 0.35, 0.25];

  // Downsampling mimics viewing the build from farther away. Pixel averaging
  // suppresses the transparent holes and 16 px texture detail in untouched
  // vanilla leaves without changing any block material in the scene.
  for (const scale of scales) {
    const width = Math.max(1, Math.round(sw * scale));
    const height = Math.max(1, Math.round(sh * scale));
    scanCanvasBuffer.width = width;
    scanCanvasBuffer.height = height;
    scanContext.imageSmoothingEnabled = scale < 1;
    scanContext.imageSmoothingQuality = 'high';
    scanContext.clearRect(0, 0, width, height);
    scanContext.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, width, height);
    const image = scanContext.getImageData(0, 0, width, height);
    const result = window.jsQR(image.data, width, height, { inversionAttempts: 'attemptBoth' });
    if (result) return { ...result, scanScale: scale, scanMode: 'luminance' };

    // A small box blur closes the transparent holes inside the untouched
    // cherry-leaf texture. The red channel then cleanly separates those pink
    // pixels from the vanilla grass tint without recoloring the rendered scene.
    const modulePixels = width / Math.max(1, state.matrix.length + 8);
    const blurRadius = Math.max(1, Math.round(modulePixels * 0.11));
    const blurredRed = boxBlurRed(image.data, width, height, blurRadius);
    const colorMask = new Uint8ClampedArray(image.data.length);
    for (const threshold of [145, 150, 155]) {
      for (let pixel = 0, index = 0; pixel < blurredRed.length; pixel++, index += 4) {
        const value = blurredRed[pixel] > threshold ? 0 : 255;
        colorMask[index] = value;
        colorMask[index + 1] = value;
        colorMask[index + 2] = value;
        colorMask[index + 3] = 255;
      }
      const colorResult = window.jsQR(colorMask, width, height, { inversionAttempts: 'dontInvert' });
      if (colorResult) return { ...colorResult, scanScale: scale, scanMode: 'vanilla-color' };
    }
  }
  return null;
}

function testSceneScan() {
  const referenceResult = scanCanvas(projectionCanvas);
  const isoResult = scanCanvas(renderer.domElement);
  const savedView = state.view;
  const savedPosition = camera.position.clone();
  const savedQuaternion = camera.quaternion.clone();
  const savedUp = camera.up.clone();
  const savedTarget = controls.target.clone();
  const savedTopPosition = topCamera.position.clone();
  const savedTopQuaternion = topCamera.quaternion.clone();
  const savedTopUp = topCamera.up.clone();
  const savedControlsEnabled = controls.enabled;
  const savedBackground = scene.background;

  // Freeze OrbitControls while taking the deterministic overhead sample. Its
  // damping state otherwise applies the previous isometric angle for one
  // frame, which is enough to break a QR decode even though the live view
  // settles correctly a moment later.
  controls.enabled = false;
  state.view = 'top';
  scene.background = topBackground;
  updateCameraTarget(lastMaxY);
  renderer.render(scene, topCamera);
  const pixelsPerBlock = Math.min(
    renderer.domElement.width / (topCamera.right - topCamera.left),
    renderer.domElement.height / (topCamera.top - topCamera.bottom)
  );
  const scanSide = Math.min(
    renderer.domElement.width,
    renderer.domElement.height,
    Math.round((state.matrix.length + 8) * pixelsPerBlock)
  );
  const scanCrop = {
    x: Math.round((renderer.domElement.width - scanSide) / 2),
    y: Math.round((renderer.domElement.height - scanSide) / 2),
    width: scanSide,
    height: scanSide
  };
  const topResult = scanCanvas(renderer.domElement, scanCrop) || scanCanvas(renderer.domElement);

  state.view = savedView;
  camera.position.copy(savedPosition);
  camera.quaternion.copy(savedQuaternion);
  camera.up.copy(savedUp);
  topCamera.position.copy(savedTopPosition);
  topCamera.quaternion.copy(savedTopQuaternion);
  topCamera.up.copy(savedTopUp);
  controls.target.copy(savedTarget);
  controls.enabled = savedControlsEnabled;
  scene.background = savedBackground;
  controls.update();

  $('scan-status').textContent = [
    `reference ${referenceResult ? 'OK' : 'FAIL'}`,
    `iso ${isoResult ? 'OK' : 'preview'}`,
    `top-tree ${topResult ? 'OK' : 'FAIL'}`
  ].join(' / ');
  const decoded = topResult || isoResult || referenceResult;
  $('status').textContent = decoded
    ? `Decoded tree QR: ${decoded.data}`
    : 'Tree QR not found. Use the top view; the QR is built into the crown blocks.';
  renderer.render(scene, state.view === 'top' ? topCamera : camera);
  const result = {
    reference: { ok: Boolean(referenceResult), data: referenceResult?.data || null },
    iso: { ok: Boolean(isoResult), data: isoResult?.data || null },
    top: { ok: Boolean(topResult), data: topResult?.data || null }
  };
  sceneCanvas.dataset.scanResult = JSON.stringify(result);
  return result;
}

function updateCameraTarget(maxY = 10) {
  controls.target.set(0, state.view === 'top' ? maxY : Math.max(5, maxY * 0.43), 0);
  if (state.view === 'top') {
    const aspect = renderer.domElement.width / Math.max(1, renderer.domElement.height);
    const baseSpan = Math.max(40, state.matrix.length + 11);
    const verticalSpan = aspect < 1 ? baseSpan / Math.max(0.01, aspect) : baseSpan;
    topCamera.left = -verticalSpan * aspect * 0.5;
    topCamera.right = verticalSpan * aspect * 0.5;
    topCamera.top = verticalSpan * 0.5;
    topCamera.bottom = -verticalSpan * 0.5;
    topCamera.position.set(0, maxY + 120, 0);
    topCamera.up.set(0, 0, -1);
    topCamera.lookAt(controls.target);
    topCamera.updateProjectionMatrix();
  } else {
    camera.fov = 36;
    const distance = Math.max(24, state.matrix.length * 1.35);
    camera.position.set(distance, distance * 0.72, distance);
    camera.up.set(0, 1, 0);
    camera.updateProjectionMatrix();
    camera.lookAt(controls.target);
  }
  controls.update();
}

function setView(view) {
  state.view = view;
  scene.background = view === 'top' ? topBackground : isometricBackground;
  controls.enabled = view !== 'top';
  document.querySelectorAll('[data-view]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
  $('view-label').textContent = view === 'top' ? 'Top' : 'Isometric';
  updateCameraTarget(lastMaxY);
}

function renderLoop() {
  if (state.view === 'top') {
    renderer.render(scene, topCamera);
  } else {
    controls.update();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(renderLoop);
}

function resize() {
  const width = Math.max(1, sceneCanvas.clientWidth);
  const height = Math.max(1, sceneCanvas.clientHeight);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  if (state.matrix.length) updateCameraTarget(lastMaxY);
}

function regenerate() {
  try {
    state.url = $('url').value.trim();
    if (!state.url) throw new Error('Enter a URL');
    state.matrix = makeMatrix(state.url);
    buildTree();
    $('status').textContent = 'Tree QR generated from 1x1x1 MC blocks. Use Top to scan the tree itself.';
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
    treeQr: true,
    formatVersion: 4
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
$('scanScene').addEventListener('click', testSceneScan);
window.addEventListener('resize', resize);
resize();
regenerate();
renderLoop();
