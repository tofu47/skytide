// The one seeded voxel world: an island in a sea, eight floating isles above it with Skycrystal
// ore, and a chunked mesh builder that only draws faces touching air. Everything here is blocks:
// get/set, collision queries, the terrain generator, and a DDA ray for mining and placing.
import { AIR, BLOCKS, CRYSTAL, DIRT, GRASS, LEAF, SHADE, STONE, TILE, WOOD, WORLD, CHUNK, SPAWN } from './config.js';
import { createRandom, fbm2, noise2 } from './random.js';

const FACE_ORDER = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];

/** The six cube faces: outward normal, four corners (outward winding) and the shade they take. */
const FACES = {
  px: { n: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: SHADE.px },
  nx: { n: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: SHADE.nx },
  py: { n: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], shade: SHADE.py },
  ny: { n: [0, -1, 0], corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], shade: SHADE.ny },
  pz: { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: SHADE.pz },
  nz: { n: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: SHADE.nz },
};

/** Which atlas tile each side of a block uses: [px, nx, py, ny, pz, nz]. */
function tilesFor(id) {
  switch (id) {
    case GRASS:
      return [TILE.grassSide, TILE.grassSide, TILE.grassTop, TILE.dirt, TILE.grassSide, TILE.grassSide];
    case DIRT:
      return [TILE.dirt, TILE.dirt, TILE.dirt, TILE.dirt, TILE.dirt, TILE.dirt];
    case STONE:
      return [TILE.stone, TILE.stone, TILE.stone, TILE.stone, TILE.stone, TILE.stone];
    case WOOD:
      return [TILE.woodSide, TILE.woodSide, TILE.woodTop, TILE.woodTop, TILE.woodSide, TILE.woodSide];
    case LEAF:
      return [TILE.leaf, TILE.leaf, TILE.leaf, TILE.leaf, TILE.leaf, TILE.leaf];
    case CRYSTAL:
      return [TILE.crystal, TILE.crystal, TILE.crystal, TILE.crystal, TILE.crystal, TILE.crystal];
    default:
      return null;
  }
}

export class VoxelWorld {
  constructor(scene, atlas) {
    this.scene = scene;
    this.sx = WORLD.sx;
    this.sy = WORLD.sy;
    this.sz = WORLD.sz;
    this.data = new Uint8Array(this.sx * this.sy * this.sz);
    this.islands = [];
    this.crystalCells = new Set();
    this.chunksX = Math.ceil(this.sx / CHUNK);
    this.chunksZ = Math.ceil(this.sz / CHUNK);
    this.meshes = new Map();
    this.dirty = new Set();
    this.group = new THREE.Group();
    this.group.name = 'voxel-world';
    scene.add(this.group);

    this.material = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true });
    // Skycrystal is unlit: its tile is its own light, so ore reads from any altitude and at night.
    this.glow = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true });
  }

  index(x, y, z) {
    return (y * this.sx + x) * this.sz + z;
  }

  inside(x, y, z) {
    return x >= 0 && x < this.sx && y >= 0 && y < this.sy && z >= 0 && z < this.sz;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return AIR;
    return this.data[this.index(x, y, z)];
  }

  isSolid(x, y, z) {
    if (!this.inside(x, y, z)) return false;
    return BLOCKS[this.data[this.index(x, y, z)]].solid;
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return false;
    const at = this.index(x, y, z);
    if (this.data[at] === id) return false;
    this.data[at] = id;
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    this.dirty.add(`${cx},${cz}`);
    if (x % CHUNK === 0) this.dirty.add(`${cx - 1},${cz}`);
    if (x % CHUNK === CHUNK - 1) this.dirty.add(`${cx + 1},${cz}`);
    if (z % CHUNK === 0) this.dirty.add(`${cx},${cz - 1}`);
    if (z % CHUNK === CHUNK - 1) this.dirty.add(`${cx},${cz + 1}`);
    return true;
  }

  /** Grow the one island and the floating isles from the seed. */
  generate(seed) {
    this.data.fill(AIR);
    this.islands = [];
    const rng = createRandom(seed);
    const cx = SPAWN.x;
    const cz = SPAWN.z;

    // The sea island: a noisy radial falloff, hills inland, a stone base below the soil.
    const heights = new Int16Array(this.sx * this.sz);
    for (let x = 0; x < this.sx; x++) {
      for (let z = 0; z < this.sz; z++) {
        const nx = (x - cx) / 30;
        const nz = (z - cz) / 30;
        const d = Math.hypot(nx, nz);
        const angle = Math.atan2(nz, nx);
        const edge = 0.9 + 0.16 * Math.sin(angle * 3 + 1.3) + 0.08 * noise2((angle + 4) / 8, seed / 97, 5, seed + 4);
        let h = 0;
        if (d < edge) {
          const fall = Math.max(0, 1 - d / edge);
          h = Math.round(9 + fall * 5 + fbm2(x / this.sx, z / this.sz, 7, 4, seed + 11) * 8 * fall);
        }
        heights[x * this.sz + z] = h;
        for (let y = 0; y <= h; y++) {
          let id = STONE;
          if (y === h) id = GRASS;
          else if (y > h - 3) id = DIRT;
          this.data[this.index(x, y, z)] = id;
        }
      }
    }

    // A handful of trees, each trunk three to five tall with a loose leaf crown.
    const trees = 11;
    for (let i = 0; i < trees; i++) {
      const x = rng.int(24, 72);
      const z = rng.int(24, 72);
      const base = heights[x * this.sz + z];
      if (base < 12 || base > 21) continue;
      const trunk = rng.int(3, 5);
      for (let y = 1; y <= trunk; y++) this.data[this.index(x, base + y, z)] = WOOD;
      const top = base + trunk;
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          for (let dy = 0; dy <= 2; dy++) {
            if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) > 4) continue;
            if (this.get(x + dx, top + dy, z + dz) === AIR && !(dx === 0 && dz === 0 && dy === 0)) {
              if (rng.chance(0.86)) this.data[this.index(x + dx, top + dy, z + dz)] = LEAF;
            }
          }
        }
      }
    }

    // Floating isles at several heights, ringing the spawn so the first flip lifts the player
    // toward one. Each is a lumpy stone lens with a grass cap, a few dangling spikes, and ore.
    const isles = [
      { cx: 48, cz: 30, cy: 38, rx: 9, rz: 7, ry: 3.8, ore: 3, tree: true },
      { cx: 29, cz: 56, cy: 47, rx: 6, rz: 7, ry: 3.1, ore: 3 },
      { cx: 64, cz: 57, cy: 52, rx: 7, rz: 5, ry: 3.6, ore: 3, tree: true },
      { cx: 24, cz: 34, cy: 58, rx: 5, rz: 6, ry: 3.0, ore: 2 },
      { cx: 70, cz: 34, cy: 64, rx: 6, rz: 5, ry: 3.2, ore: 2 },
      { cx: 50, cz: 70, cy: 69, rx: 7, rz: 6, ry: 3.8, ore: 3 },
      { cx: 16, cz: 62, cy: 73, rx: 4, rz: 4, ry: 2.4, ore: 2 },
      { cx: 78, cz: 70, cy: 51, rx: 4, rz: 4, ry: 2.6, ore: 2 },
      // The first isle sits right over the spawn beach, so the very first flip carries the
      // player up onto something instead of straight past it into the sky ceiling.
      { cx: 45, cz: 50, cy: 33, rx: 5, rz: 4, ry: 2.4, ore: 2 },
    ];
    for (const spec of isles) this.islands.push(this.carveIsle(rng, spec));

    // Remember which crystals are the world's own ore, so a crystal the player places and
    // reclaims can never count toward the twelve twice.
    this.crystalCells = new Set();
    for (let y = 0; y < this.sy; y++) {
      for (let x = 0; x < this.sx; x++) {
        for (let z = 0; z < this.sz; z++) {
          if (this.data[this.index(x, y, z)] === CRYSTAL) this.crystalCells.add(`${x},${y},${z}`);
        }
      }
    }

    this.rebuildAll();
  }

  /** Carve one floating island and scatter crystal clusters over its exposed stone. */
  carveIsle(rng, spec) {
    const { cx, cy, cz, rx, rz, ry } = spec;
    const wobble = rng.range(0.7, 1.3);
    const topCells = [];
    for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
      for (let dz = -Math.ceil(rz); dz <= Math.ceil(rz); dz++) {
        const q = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
        if (q > 1.05) continue;
        const shell = Math.sqrt(Math.max(0, 1 - q));
        const noise = fbm2((cx + dx) / 96, (cz + dz) / 96, 9, 3, 900 + cy);
        const up = Math.round(ry * shell * (0.45 + noise * 0.8)) + 1;
        const down = Math.round(ry * shell * (1.1 + wobble * 0.25));
        for (let dy = -down; dy <= up; dy++) {
          const x = cx + dx;
          const y = cy + dy;
          const z = cz + dz;
          if (!this.inside(x, y, z)) continue;
          this.data[this.index(x, y, z)] = STONE;
        }
      }
    }
    // Grass and soil caps: walk each column from the top of the island down.
    for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
      for (let dz = -Math.ceil(rz); dz <= Math.ceil(rz); dz++) {
        const x = cx + dx;
        const z = cz + dz;
        if (!this.inside(x, cy, z)) continue;
        let top = -1;
        for (let y = cy + Math.ceil(ry) + 2; y >= cy - Math.ceil(ry) - 4; y--) {
          if (this.get(x, y, z) === STONE) {
            top = y;
            break;
          }
        }
        if (top < 0) continue;
        this.data[this.index(x, top, z)] = GRASS;
        if (this.get(x, top - 1, z) === STONE) this.data[this.index(x, top - 1, z)] = DIRT;
        if (this.get(x, top - 2, z) === STONE) this.data[this.index(x, top - 2, z)] = DIRT;
        topCells.push({ x, y: top, z });
      }
    }
    // Dangling stone teeth under the lens.
    for (let i = 0; i < 4; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(0.2, 0.85);
      const x = Math.round(cx + Math.cos(a) * rx * r);
      const z = Math.round(cz + Math.sin(a) * rz * r);
      let bottom = -1;
      for (let y = cy - 2; y > cy - Math.ceil(ry) - 6; y--) {
        if (this.get(x, y, z) === STONE) {
          bottom = y;
          break;
        }
      }
      if (bottom < 0) continue;
      const len = rng.int(1, 3);
      for (let k = 1; k <= len; k++) {
        if (this.inside(x, bottom - k, z)) this.data[this.index(x, bottom - k, z)] = STONE;
      }
    }
    // Ore: clusters of bright crystal on the underside and rim, where the flip brings you.
    const placed = [];
    let tries = 0;
    while (placed.length < spec.ore * 2 && tries < 300) {
      tries++;
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(0.25, 0.92);
      const x = Math.round(cx + Math.cos(a) * rx * r);
      const z = Math.round(cz + Math.sin(a) * rz * r);
      let bottom = -1;
      for (let y = cy - 1; y > cy - Math.ceil(ry) - 7; y--) {
        if (this.get(x, y, z) === STONE) {
          bottom = y;
          break;
        }
      }
      if (bottom < 0) continue;
      const size = rng.int(1, 3);
      for (let k = 0; k < size; k++) {
        const yy = bottom + k;
        if (this.get(x, yy, z) === STONE) this.data[this.index(x, yy, z)] = CRYSTAL;
      }
      // A plus of ore on the underside, so a cluster reads as one bright facet from below.
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (this.get(x + dx, bottom, z + dz) === STONE && rng.chance(0.7)) {
          this.data[this.index(x + dx, bottom, z + dz)] = CRYSTAL;
        }
      }
      placed.push({ x, y: bottom, z });
    }
    // A small tree on the wide isles, for silhouette and sap-free wood.
    if (spec.tree && topCells.length > 0) {
      const spot = topCells[Math.floor(topCells.length / 2)];
      const trunk = 3;
      for (let k = 1; k <= trunk; k++) this.data[this.index(spot.x, spot.y + k, spot.z)] = WOOD;
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          for (let dy = 0; dy <= 2; dy++) {
            if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) > 3) continue;
            const x = spot.x + dx;
            const y = spot.y + trunk + dy;
            const z = spot.z + dz;
            if (this.inside(x, y, z) && this.get(x, y, z) === AIR) this.data[this.index(x, y, z)] = LEAF;
          }
        }
      }
    }
    return { ...spec, bottom: cy - Math.ceil(ry) - 2, top: cy + Math.ceil(ry) };
  }

  blockName(id) {
    return BLOCKS[id]?.name ?? 'Air';
  }

  /** Take an ore cell out of the unclaimed set; true only the first time it is mined. */
  takeCrystal(x, y, z) {
    const key = `${x},${y},${z}`;
    if (!this.crystalCells.has(key)) return false;
    this.crystalCells.delete(key);
    return true;
  }

  /** The highest solid block in a column, or -1 for open sea. */
  columnTop(x, z) {
    for (let y = this.sy - 1; y >= 0; y--) if (this.isSolid(x, y, z)) return y;
    return -1;
  }

  /** The highest solid block below `from`: ground level, never the isles overhead. */
  groundTop(x, z, from = 25) {
    for (let y = Math.min(from, this.sy - 1); y >= 0; y--) if (this.isSolid(x, y, z)) return y;
    return -1;
  }

  /** Rebuild every chunk's mesh; called after generation. */
  rebuildAll() {
    this.dirty.clear();
    for (let cx = 0; cx < this.chunksX; cx++) {
      for (let cz = 0; cz < this.chunksZ; cz++) this.buildChunk(cx, cz);
    }
  }

  /** Rebuild only the chunks a dig or a place touched. */
  flush() {
    if (this.dirty.size === 0) return;
    const list = [...this.dirty];
    this.dirty.clear();
    for (const key of list) {
      const [cx, cz] = key.split(',').map(Number);
      if (cx < 0 || cz < 0 || cx >= this.chunksX || cz >= this.chunksZ) continue;
      this.buildChunk(cx, cz);
    }
  }

  buildChunk(cx, cz) {
    const pos = [];
    const nor = [];
    const uv = [];
    const col = [];
    const idx = [];
    const gpos = [];
    const gnor = [];
    const guv = [];
    const gcol = [];
    const gidx = [];
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;
    const x1 = Math.min(this.sx, x0 + CHUNK);
    const z1 = Math.min(this.sz, z0 + CHUNK);

    for (let y = 0; y < this.sy; y++) {
      for (let x = x0; x < x1; x++) {
        for (let z = z0; z < z1; z++) {
          const id = this.data[this.index(x, y, z)];
          if (id === AIR) continue;
          const tiles = tilesFor(id);
          const isGlow = id === CRYSTAL;
          const P = isGlow ? gpos : pos;
          const N = isGlow ? gnor : nor;
          const U = isGlow ? guv : uv;
          const C = isGlow ? gcol : col;
          const I = isGlow ? gidx : idx;
          for (let f = 0; f < 6; f++) {
            const face = FACES[FACE_ORDER[f]];
            const nx = x + face.n[0];
            const ny = y + face.n[1];
            const nz = z + face.n[2];
            if (this.isSolid(nx, ny, nz)) continue;
            const base = P.length / 3;
            const t = tiles[f];
            const tx = t % 4;
            const ty = Math.floor(t / 4);
            const inset = 0.002;
            const u0 = tx / 4 + inset;
            const u1 = (tx + 1) / 4 - inset;
            const vLow = 1 - (ty + 1) / 2 + inset;
            const vHigh = 1 - ty / 2 - inset;
            const faceUV = [
              [u0, vLow],
              [u1, vLow],
              [u1, vHigh],
              [u0, vHigh],
            ];
            for (let k = 0; k < 4; k++) {
              const c = face.corners[k];
              P.push(x + c[0], y + c[1], z + c[2]);
              N.push(face.n[0], face.n[1], face.n[2]);
              U.push(faceUV[k][0], faceUV[k][1]);
              C.push(face.shade, face.shade, face.shade);
            }
            I.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }

    const key = `${cx},${cz}`;
    const old = this.meshes.get(key);
    if (old) {
      this.group.remove(old.opaque, old.glow);
      old.opaque.geometry.dispose();
      old.glow.geometry.dispose();
    }
    const make = (p, n, u, c, i, material) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      geometry.setIndex(i);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = true;
      return mesh;
    };
    const opaque = make(pos, nor, uv, col, idx, this.material);
    const glow = make(gpos, gnor, guv, gcol, gidx, this.glow);
    glow.visible = gidx.length > 0;
    this.group.add(opaque, glow);
    this.meshes.set(key, { opaque, glow });
  }

  /**
   * Walk the voxel grid from `origin` along `dir` (a unit vector) up to `maxDist`. Returns the
   * first solid cell, the face normal that was crossed, and the empty cell in front of it.
   */
  raycast(origin, dir, maxDist) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : -1;
    const stepY = dir.y > 0 ? 1 : -1;
    const stepZ = dir.z > 0 ? 1 : -1;
    const dX = Math.abs(1 / (dir.x || 1e-9));
    const dY = Math.abs(1 / (dir.y || 1e-9));
    const dZ = Math.abs(1 / (dir.z || 1e-9));
    let tX = ((stepX > 0 ? x + 1 - origin.x : origin.x - x) || 1e-9) * dX;
    let tY = ((stepY > 0 ? y + 1 - origin.y : origin.y - y) || 1e-9) * dY;
    let tZ = ((stepZ > 0 ? z + 1 - origin.z : origin.z - z) || 1e-9) * dZ;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let t = 0;
    for (let guard = 0; guard < 256; guard++) {
      if (this.isSolid(x, y, z)) {
        return { hit: true, x, y, z, nx, ny, nz, dist: t };
      }
      if (tX < tY && tX < tZ) {
        x += stepX;
        t = tX;
        tX += dX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tY < tZ) {
        y += stepY;
        t = tY;
        tY += dY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        t = tZ;
        tZ += dZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
      if (t > maxDist) return { hit: false };
    }
    return { hit: false };
  }

  /** Does a box centred on (x,z) with the player's footprint overlap any solid cell? */
  boxHits(minX, minY, minZ, maxX, maxY, maxZ) {
    const x0 = Math.floor(minX + 1e-5);
    const x1 = Math.floor(maxX - 1e-5);
    const y0 = Math.floor(minY + 1e-5);
    const y1 = Math.floor(maxY - 1e-5);
    const z0 = Math.floor(minZ + 1e-5);
    const z1 = Math.floor(maxZ - 1e-5);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          if (this.isSolid(x, y, z)) return true;
        }
      }
    }
    return false;
  }
}
