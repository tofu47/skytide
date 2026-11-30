// The block world: one seeded island in a shallow sea, nine floating isles above it, and the
// chunk mesher that draws only faces which touch open air. Mining, placing, collision and the
// crosshair all speak to this one grid; nothing outside it knows how a block is drawn.
import {
  FIELD,
  FACELIGHT,
  TILE,
  NOTHING,
  TURF,
  SOIL,
  ROCK,
  TIMBER,
  FOLIAGE,
  SHARD,
  KINDS,
} from './rules.js';
import { makeDice, terrainNoise } from './seed.js';

const W = FIELD.width;
const H = FIELD.height;
const D = FIELD.depth;
const CHUNK = FIELD.slice;

// The six faces in a fixed order: +x, -x, +y, -y, +z, -z. Corners run counter-clockwise seen
// from outside the cube, which is the winding three.js calls the front.
const FACES = [
  { normal: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], light: FACELIGHT.east },
  { normal: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], light: FACELIGHT.west },
  { normal: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], light: FACELIGHT.up },
  { normal: [0, -1, 0], corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], light: FACELIGHT.down },
  { normal: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], light: FACELIGHT.south },
  { normal: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], light: FACELIGHT.north },
];

/** Which atlas tile each face uses, in the face order above. */
const FACE_TILES = {
  [TURF]: [TILE.turfSide, TILE.turfSide, TILE.turfTop, TILE.soil, TILE.turfSide, TILE.turfSide],
  [SOIL]: [TILE.soil, TILE.soil, TILE.soil, TILE.soil, TILE.soil, TILE.soil],
  [ROCK]: [TILE.rock, TILE.rock, TILE.rock, TILE.rock, TILE.rock, TILE.rock],
  [TIMBER]: [TILE.bark, TILE.bark, TILE.rings, TILE.rings, TILE.bark, TILE.bark],
  [FOLIAGE]: [TILE.foliage, TILE.foliage, TILE.foliage, TILE.foliage, TILE.foliage, TILE.foliage],
  [SHARD]: [TILE.shard, TILE.shard, TILE.shard, TILE.shard, TILE.shard, TILE.shard],
};

// The floating isles, listed from the one nearest the spawn to the highest. Ore counts are the
// clusters seeded on each underside, so the whole sky holds far more than the twelve needed.
const SKY_ISLES = [
  { x: 45, y: 33, z: 51, rx: 5, rz: 4, ry: 2.4, ore: 2 },
  { x: 48, y: 38, z: 31, rx: 9, rz: 7, ry: 3.8, ore: 3, tree: true },
  { x: 29, y: 47, z: 55, rx: 6, rz: 7, ry: 3.1, ore: 3 },
  { x: 65, y: 52, z: 57, rx: 7, rz: 5, ry: 3.6, ore: 3, tree: true },
  { x: 24, y: 58, z: 34, rx: 5, rz: 6, ry: 3.0, ore: 2 },
  { x: 71, y: 64, z: 34, rx: 6, rz: 5, ry: 3.2, ore: 2 },
  { x: 50, y: 69, z: 70, rx: 7, rz: 6, ry: 3.8, ore: 3 },
  { x: 17, y: 73, z: 63, rx: 4, rz: 4, ry: 2.4, ore: 2 },
  { x: 78, y: 51, z: 70, rx: 4, rz: 4, ry: 2.6, ore: 2 },
];

export class VoxelField {
  constructor(scene, atlas) {
    this.scene = scene;
    this.cells = new Uint8Array(W * H * D);
    this.isles = [];
    this.oreCells = new Set();
    this.chunksX = Math.ceil(W / CHUNK);
    this.chunksZ = Math.ceil(D / CHUNK);
    this.meshes = new Map();
    this.stale = new Set();
    this.group = new THREE.Group();
    this.group.name = 'voxel-field';
    scene.add(this.group);
    this.solidMaterial = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true });
    this.litMaterial = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true });
  }

  offset(x, y, z) {
    return (y * W + x) * D + z;
  }

  inside(x, y, z) {
    return x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < D;
  }

  get(x, y, z) {
    return this.inside(x, y, z) ? this.cells[this.offset(x, y, z)] : NOTHING;
  }

  solid(x, y, z) {
    if (!this.inside(x, y, z)) return false;
    const kind = KINDS[this.cells[this.offset(x, y, z)]];
    return Boolean(kind && kind.solid);
  }

  titleOf(id) {
    return KINDS[id]?.title ?? 'Air';
  }

  /** Write a cell and mark the chunks whose visible faces changed. */
  set(x, y, z, kind) {
    if (!this.inside(x, y, z)) return false;
    const at = this.offset(x, y, z);
    if (this.cells[at] === kind) return false;
    this.cells[at] = kind;
    const sx = x % CHUNK;
    const sz = z % CHUNK;
    const cx = (x - sx) / CHUNK;
    const cz = (z - sz) / CHUNK;
    this.stale.add(`${cx},${cz}`);
    if (sx === 0) this.stale.add(`${cx - 1},${cz}`);
    if (sx === CHUNK - 1) this.stale.add(`${cx + 1},${cz}`);
    if (sz === 0) this.stale.add(`${cx},${cz - 1}`);
    if (sz === CHUNK - 1) this.stale.add(`${cx},${cz + 1}`);
    return true;
  }

  /** Take an original ore cell; true only the first time, so a placed shard cannot score twice. */
  claimOre(x, y, z) {
    const key = `${x},${y},${z}`;
    if (!this.oreCells.has(key)) return false;
    this.oreCells.delete(key);
    return true;
  }

  /** Grow the island, its trees, and the sky isles from the seed. */
  generate(seed) {
    this.cells.fill(NOTHING);
    this.isles = [];
    this.oreCells.clear();
    const dice = makeDice(seed);
    const hub = FIELD.hub;
    const heights = new Int16Array(W * D);

    for (let x = 0; x < W; x++) {
      for (let z = 0; z < D; z++) {
        const nx = (x - hub) / 29;
        const nz = (z - hub) / 29;
        const radius = Math.hypot(nx, nz);
        const bearing = Math.atan2(nz, nx);
        const coast =
          0.9 +
          0.13 * Math.sin(bearing * 3 + 1.1) +
          0.1 * (terrainNoise((bearing + 6) / 14, 0.37, 5, 2, seed + 41) - 0.5);
        let height = 0;
        if (radius < coast) {
          const inland = 1 - radius / coast;
          const roll = terrainNoise(x / W, z / D, 6, 4, seed + 11);
          height = Math.round(8 + inland * 6 + roll * 9 * inland);
        }
        heights[x * D + z] = height;
        for (let y = 0; y <= height; y++) {
          let kind = ROCK;
          if (y === height) kind = TURF;
          else if (y >= height - 2) kind = SOIL;
          this.cells[this.offset(x, y, z)] = kind;
        }
      }
    }

    for (let i = 0; i < 11; i++) {
      const x = dice.int(23, 73);
      const z = dice.int(23, 73);
      const base = heights[x * D + z];
      if (base < 12 || base > 25) continue;
      this.plantTree(dice, x, base + 1, z, dice.int(3, 5), 2, 4);
    }

    for (const spec of SKY_ISLES) this.isles.push(this.raiseIsle(dice, spec));

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          if (this.cells[this.offset(x, y, z)] === SHARD) this.oreCells.add(`${x},${y},${z}`);
        }
      }
    }

    this.rebuild();
  }

  /** A trunk with a loose crown; skips any cell already filled. */
  plantTree(dice, x, baseY, z, trunk, crownWidth, crownRise) {
    for (let step = 0; step < trunk; step++) {
      const y = baseY + step;
      if (this.inside(x, y, z) && this.get(x, y, z) === NOTHING) this.cells[this.offset(x, y, z)] = TIMBER;
    }
    const top = baseY + trunk;
    for (let dx = -crownWidth; dx <= crownWidth; dx++) {
      for (let dz = -crownWidth; dz <= crownWidth; dz++) {
        for (let dy = 0; dy <= crownRise; dy++) {
          if (Math.abs(dx) + Math.abs(dz) + dy > crownWidth + 2) continue;
          if (dx === 0 && dz === 0 && dy === 0) continue;
          if (!dice.odds(0.88)) continue;
          const tx = x + dx;
          const ty = top + dy;
          const tz = z + dz;
          if (this.inside(tx, ty, tz) && this.get(tx, ty, tz) === NOTHING) {
            this.cells[this.offset(tx, ty, tz)] = FOLIAGE;
          }
        }
      }
    }
  }

  /** Carve one lens-shaped sky isle, cap its top, hang teeth below it and seed its ore. */
  raiseIsle(dice, spec) {
    const reachX = Math.ceil(spec.rx);
    const reachZ = Math.ceil(spec.rz);
    const wobble = dice.float(0.8, 1.2);
    for (let dx = -reachX; dx <= reachX; dx++) {
      for (let dz = -reachZ; dz <= reachZ; dz++) {
        const q = (dx * dx) / (spec.rx * spec.rx) + (dz * dz) / (spec.rz * spec.rz);
        if (q > 1.04) continue;
        const shell = Math.sqrt(Math.max(0, 1 - q));
        const grain = terrainNoise((spec.x + dx) / W, (spec.z + dz) / D, 8, 3, 800 + spec.y);
        const above = Math.round(spec.ry * shell * (0.5 + grain * 0.7)) + 1;
        const below = Math.round(spec.ry * shell * (1.12 + wobble * 0.22));
        for (let dy = -below; dy <= above; dy++) {
          const x = spec.x + dx;
          const y = spec.y + dy;
          const z = spec.z + dz;
          if (this.inside(x, y, z)) this.cells[this.offset(x, y, z)] = ROCK;
        }
      }
    }

    const tops = [];
    for (let dx = -reachX; dx <= reachX; dx++) {
      for (let dz = -reachZ; dz <= reachZ; dz++) {
        const x = spec.x + dx;
        const z = spec.z + dz;
        if (!this.inside(x, spec.y, z)) continue;
        let top = -1;
        for (let y = spec.y + reachZ + 4; y >= spec.y - reachZ - 6; y--) {
          if (this.get(x, y, z) === ROCK) {
            top = y;
            break;
          }
        }
        if (top < 0) continue;
        this.cells[this.offset(x, top, z)] = TURF;
        for (let step = 1; step <= 2; step++) {
          if (this.get(x, top - step, z) === ROCK) this.cells[this.offset(x, top - step, z)] = SOIL;
        }
        tops.push({ x, y: top, z });
      }
    }

    for (let i = 0; i < 4; i++) {
      const angle = dice.float(0, Math.PI * 2);
      const spread = dice.float(0.2, 0.85);
      const x = Math.round(spec.x + Math.cos(angle) * spec.rx * spread);
      const z = Math.round(spec.z + Math.sin(angle) * spec.rz * spread);
      let foot = -1;
      for (let y = spec.y - 2; y > spec.y - reachZ - 10; y--) {
        if (this.get(x, y, z) === ROCK) {
          foot = y;
          break;
        }
      }
      if (foot < 0) continue;
      const length = dice.int(1, 3);
      for (let k = 1; k <= length; k++) {
        if (this.inside(x, foot - k, z)) this.cells[this.offset(x, foot - k, z)] = ROCK;
      }
    }

    let seams = 0;
    let tries = 0;
    while (seams < spec.ore * 2 && tries < 260) {
      tries++;
      const angle = dice.float(0, Math.PI * 2);
      const spread = dice.float(0.25, 0.9);
      const x = Math.round(spec.x + Math.cos(angle) * spec.rx * spread);
      const z = Math.round(spec.z + Math.sin(angle) * spec.rz * spread);
      let foot = -1;
      for (let y = spec.y - 1; y > spec.y - reachZ - 10; y--) {
        if (this.get(x, y, z) === ROCK) {
          foot = y;
          break;
        }
      }
      if (foot < 0) continue;
      const size = dice.int(1, 3);
      for (let k = 0; k < size; k++) {
        if (this.get(x, foot + k, z) === ROCK) this.cells[this.offset(x, foot + k, z)] = SHARD;
      }
      for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (this.get(x + ax, foot, z + az) === ROCK && dice.odds(0.65)) {
          this.cells[this.offset(x + ax, foot, z + az)] = SHARD;
        }
      }
      seams++;
    }

    if (spec.tree && tops.length > 0) {
      const spot = tops[tops.length >> 1];
      this.plantTree(dice, spot.x, spot.y + 1, spot.z, 3, 2, 3);
    }

    return { ...spec, floor: spec.y - reachZ - 2 };
  }

  rebuild() {
    this.stale.clear();
    for (let cx = 0; cx < this.chunksX; cx++) {
      for (let cz = 0; cz < this.chunksZ; cz++) this.meshChunk(cx, cz);
    }
  }

  flush() {
    if (this.stale.size === 0) return;
    const keys = [...this.stale];
    this.stale.clear();
    for (const key of keys) {
      const [cx, cz] = key.split(',').map(Number);
      if (cx < 0 || cz < 0 || cx >= this.chunksX || cz >= this.chunksZ) continue;
      this.meshChunk(cx, cz);
    }
  }

  meshChunk(cx, cz) {
    const solid = { pos: [], nor: [], uv: [], col: [], idx: [] };
    const lit = { pos: [], nor: [], uv: [], col: [], idx: [] };
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;
    const x1 = Math.min(W, x0 + CHUNK);
    const z1 = Math.min(D, z0 + CHUNK);

    for (let y = 0; y < H; y++) {
      for (let x = x0; x < x1; x++) {
        for (let z = z0; z < z1; z++) {
          const id = this.cells[this.offset(x, y, z)];
          if (id === NOTHING) continue;
          const tiles = FACE_TILES[id];
          if (!tiles) continue;
          const bucket = id === SHARD ? lit : solid;
          for (let f = 0; f < 6; f++) {
            const face = FACES[f];
            const [nx, ny, nz] = face.normal;
            if (this.solid(x + nx, y + ny, z + nz)) continue;
            const tile = tiles[f];
            const tx = tile % ATLAS_ACROSS;
            const ty = Math.floor(tile / ATLAS_ACROSS);
            const pad = 0.002;
            const u0 = tx / ATLAS_ACROSS + pad;
            const u1 = (tx + 1) / ATLAS_ACROSS - pad;
            const v0 = 1 - (ty + 1) / ATLAS_DOWN + pad;
            const v1 = 1 - ty / ATLAS_DOWN - pad;
            const base = bucket.pos.length / 3;
            for (let k = 0; k < 4; k++) {
              const corner = face.corners[k];
              bucket.pos.push(x + corner[0], y + corner[1], z + corner[2]);
              bucket.nor.push(nx, ny, nz);
              bucket.uv.push(k === 1 || k === 2 ? u1 : u0, k >= 2 ? v1 : v0);
              bucket.col.push(face.light, face.light, face.light);
            }
            bucket.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }

    const key = `${cx},${cz}`;
    const previous = this.meshes.get(key);
    if (previous) {
      this.group.remove(previous.solid, previous.lit);
      previous.solid.geometry.dispose();
      previous.lit.geometry.dispose();
    }
    const build = (bucket, material) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.nor, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(bucket.col, 3));
      geometry.setIndex(bucket.idx);
      return new THREE.Mesh(geometry, material);
    };
    const solidMesh = build(solid, this.solidMaterial);
    const litMesh = build(lit, this.litMaterial);
    litMesh.visible = lit.idx.length > 0;
    this.group.add(solidMesh, litMesh);
    this.meshes.set(key, { solid: solidMesh, lit: litMesh });
  }

  /** The highest solid cell in a column at or below `from`, or -1. */
  topAt(x, z, from = H - 1) {
    for (let y = Math.min(from, H - 1); y >= 0; y--) if (this.solid(x, y, z)) return y;
    return -1;
  }

  /** Walk a ray through the grid; return the first solid cell and the face it was entered by. */
  march(origin, direction, maxDistance) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = direction.x >= 0 ? 1 : -1;
    const stepY = direction.y >= 0 ? 1 : -1;
    const stepZ = direction.z >= 0 ? 1 : -1;
    const deltaX = Math.abs(1 / (direction.x || 1e-9));
    const deltaY = Math.abs(1 / (direction.y || 1e-9));
    const deltaZ = Math.abs(1 / (direction.z || 1e-9));
    let nextX = ((stepX > 0 ? x + 1 - origin.x : origin.x - x) || 1e-9) * deltaX;
    let nextY = ((stepY > 0 ? y + 1 - origin.y : origin.y - y) || 1e-9) * deltaY;
    let nextZ = ((stepZ > 0 ? z + 1 - origin.z : origin.z - z) || 1e-9) * deltaZ;
    let faceX = 0;
    let faceY = 0;
    let faceZ = 0;
    let travelled = 0;
    for (let guard = 0; guard < 220; guard++) {
      if (this.solid(x, y, z)) {
        return { found: true, x, y, z, nx: faceX, ny: faceY, nz: faceZ, distance: travelled };
      }
      if (nextX < nextY && nextX < nextZ) {
        x += stepX;
        travelled = nextX;
        nextX += deltaX;
        faceX = -stepX;
        faceY = 0;
        faceZ = 0;
      } else if (nextY < nextZ) {
        y += stepY;
        travelled = nextY;
        nextY += deltaY;
        faceX = 0;
        faceY = -stepY;
        faceZ = 0;
      } else {
        z += stepZ;
        travelled = nextZ;
        nextZ += deltaZ;
        faceX = 0;
        faceY = 0;
        faceZ = -stepZ;
      }
      if (travelled > maxDistance) return { found: false };
    }
    return { found: false };
  }

  /** True when any solid cell overlaps the given box. */
  boxTouches(minX, minY, minZ, maxX, maxY, maxZ) {
    const x0 = Math.floor(minX + 1e-5);
    const x1 = Math.floor(maxX - 1e-5);
    const y0 = Math.floor(minY + 1e-5);
    const y1 = Math.floor(maxY - 1e-5);
    const z0 = Math.floor(minZ + 1e-5);
    const z1 = Math.floor(maxZ - 1e-5);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          if (this.solid(x, y, z)) return true;
        }
      }
    }
    return false;
  }
}

const ATLAS_ACROSS = 4;
const ATLAS_DOWN = 2;
