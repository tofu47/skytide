// The game's only art: a 64x32 canvas painted in code with seeded noise, cut into eight 16x16
// tiles (grass top and side, dirt, stone, bark, rings, leaves, skycrystal). No image files, no
// network: the CanvasTexture is built at boot from this module.
import { ATLAS, TILE } from './config.js';
import { createRandom } from './random.js';

const PX = ATLAS.px;

/** Paint one 16x16 tile with a base, a grain amount and an optional detail painter. */
function tile(ctx, index, rng, base, grain, detail) {
  const ox = (index % ATLAS.cols) * PX;
  const oy = Math.floor(index / ATLAS.cols) * PX;
  const [r, g, b] = base;
  for (let y = 0; y < PX; y++) {
    for (let x = 0; x < PX; x++) {
      const n = (rng.next() - 0.5) * grain;
      const m = 1 + n;
      ctx.fillStyle = `rgb(${Math.max(0, Math.min(255, Math.round(r * m)))},${Math.max(0, Math.min(255, Math.round(g * m)))},${Math.max(0, Math.min(255, Math.round(b * m)))})`;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
  if (detail) detail(ctx, ox, oy, rng);
}

/** A tuft of darker blades, used on the grass top and the lip of the grass side. */
function blades(ctx, ox, oy, rng, color, y0 = 0, height = 16) {
  ctx.fillStyle = color;
  for (let i = 0; i < 14; i++) {
    const x = rng.int(0, 15);
    const y = rng.int(y0, Math.max(y0, y0 + height - 1));
    const h = rng.int(1, 3);
    ctx.fillRect(ox + x, oy + y, 1, h);
  }
}

/** Make the atlas: each tile is drawn from a fixed local RNG, so the same seed paints the same art. */
export function createBlockAtlas(seed = 7351) {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS.cols * PX;
  canvas.height = ATLAS.rows * PX;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const rng = createRandom(seed >>> 0);

  // Grass top: a bright green with darker clumps and a few pale blades.
  tile(ctx, TILE.grassTop, rng, [104, 158, 66], 0.35, (c, ox, oy, r) => {
    blades(c, ox, oy, r, 'rgb(74,124,48)');
    blades(c, ox, oy, r, 'rgb(130,180,86)');
    c.fillStyle = 'rgba(48,92,38,0.55)';
    for (let i = 0; i < 5; i++) c.fillRect(ox + r.int(0, 14), oy + r.int(0, 14), r.int(1, 3), 1);
  });
  // Grass side: dirt with a ragged green lip at the top.
  tile(ctx, TILE.grassSide, rng, [132, 92, 58], 0.34, (c, ox, oy, r) => {
    for (let x = 0; x < 16; x++) {
      const h = 3 + (r.chance(0.4) ? 1 : 0) + (r.chance(0.2) ? 1 : 0);
      c.fillStyle = x % 3 === 0 ? 'rgb(96,148,60)' : 'rgb(108,164,68)';
      c.fillRect(ox + x, oy, 1, h);
      if (r.chance(0.3)) c.fillRect(ox + x, oy + h, 1, 1);
    }
    c.fillStyle = 'rgb(84,58,36)';
    for (let i = 0; i < 6; i++) c.fillRect(ox + r.int(0, 15), oy + r.int(5, 15), 1, 1);
  });
  // Dirt: clods and small pebbles.
  tile(ctx, TILE.dirt, rng, [129, 88, 54], 0.3, (c, ox, oy, r) => {
    for (let i = 0; i < 12; i++) {
      c.fillStyle = r.chance(0.5) ? 'rgb(104,68,40)' : 'rgb(154,110,72)';
      c.fillRect(ox + r.int(0, 15), oy + r.int(0, 15), r.int(1, 2), r.int(1, 2));
    }
  });
  // Stone: cool grey with cracks and a few pale flecks.
  tile(ctx, TILE.stone, rng, [122, 128, 138], 0.22, (c, ox, oy, r) => {
    c.strokeStyle = 'rgb(92,98,110)';
    c.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      const x = ox + r.int(1, 12);
      const y = oy + r.int(1, 12);
      c.moveTo(x, y);
      c.lineTo(x + r.int(2, 6), y + r.int(0, 3));
      c.stroke();
    }
    for (let i = 0; i < 8; i++) {
      c.fillStyle = 'rgb(152,158,168)';
      c.fillRect(ox + r.int(0, 15), oy + r.int(0, 15), 1, 1);
    }
  });
  // Bark: vertical grooves.
  tile(ctx, TILE.woodSide, rng, [154, 108, 62], 0.24, (c, ox, oy, r) => {
    for (let x = 0; x < 16; x += 3) {
      c.fillStyle = 'rgb(112,74,42)';
      c.fillRect(ox + x + r.int(0, 1), oy, 1, 16);
    }
    c.fillStyle = 'rgb(186,138,84)';
    for (let i = 0; i < 9; i++) c.fillRect(ox + r.int(0, 15), oy + r.int(0, 15), 1, r.int(1, 4));
  });
  // Rings: a cut-trunk top.
  tile(ctx, TILE.woodTop, rng, [176, 132, 80], 0.16, (c, ox, oy, r) => {
    c.strokeStyle = 'rgb(136,94,52)';
    c.lineWidth = 1;
    for (let d = 2; d <= 6; d += 2) {
      c.beginPath();
      c.arc(ox + 8, oy + 8, d, 0, Math.PI * 2);
      c.stroke();
    }
    c.fillStyle = 'rgb(110,72,38)';
    c.fillRect(ox + 8, oy + 8, 1, 1);
  });
  // Leaves: mottled, with a few see-through dark pits.
  tile(ctx, TILE.leaf, rng, [72, 138, 64], 0.4, (c, ox, oy, r) => {
    for (let i = 0; i < 26; i++) {
      c.fillStyle = r.chance(0.5) ? 'rgb(52,110,52)' : 'rgb(96,168,82)';
      c.fillRect(ox + r.int(0, 15), oy + r.int(0, 15), r.int(1, 2), r.int(1, 2));
    }
    c.fillStyle = 'rgb(36,78,42)';
    for (let i = 0; i < 6; i++) c.fillRect(ox + r.int(0, 15), oy + r.int(0, 15), 1, 1);
  });
  // Skycrystal: a dark teal shell around bright, faceted shards.
  tile(ctx, TILE.crystal, rng, [24, 102, 120], 0.18, (c, ox, oy, r) => {
    const shards = [
      [3, 12, 4, 3],
      [8, 6, 3, 3],
      [11, 11, 3, 3],
      [6, 9, 2, 2],
    ];
    for (const [x, y, w, h] of shards) {
      c.fillStyle = 'rgb(72,232,246)';
      c.fillRect(ox + x, oy + y, w, h);
      c.fillStyle = 'rgb(196,255,255)';
      c.fillRect(ox + x, oy + y, 1, 1);
      c.fillStyle = 'rgb(26,146,178)';
      c.fillRect(ox + x + w - 1, oy + y + h - 1, 1, 1);
    }
    c.fillStyle = 'rgba(150,255,255,0.5)';
    for (let i = 0; i < 7; i++) c.fillRect(ox + r.int(0, 15), oy + r.int(0, 15), 1, 1);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}
