// Every pixel SKYTIDE shows is painted at boot on a canvas: the eight-tile block sheet, the
// rippling sea sheet, and the soft round sprite the sparks are drawn with. There are no image
// files and no network requests; the seed decides the grain so a shared link paints the same art.
import { ATLAS, TILE } from './rules.js';
import { makeDice } from './seed.js';

const S = ATLAS.size;
const clampByte = (n) => Math.max(0, Math.min(255, Math.round(n)));

/** Fill one tile with a mottled base colour, then hand it to a detail painter. */
function paintTile(ctx, slot, dice, base, grain, detail) {
  const left = (slot % ATLAS.across) * S;
  const top = Math.floor(slot / ATLAS.across) * S;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const shade = 1 + (dice.draw() - 0.5) * grain;
      ctx.fillStyle = `rgb(${clampByte(base[0] * shade)},${clampByte(base[1] * shade)},${clampByte(base[2] * shade)})`;
      ctx.fillRect(left + x, top + y, 1, 1);
    }
  }
  detail?.(ctx, left, top, dice);
}

const dot = (ctx, x, y, color) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
};

/** Short vertical strokes, used for grass blades and bark grain. */
function strokes(ctx, left, top, dice, color, count, maxHeight = 3) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    ctx.fillRect(left + dice.int(0, 15), top + dice.int(0, 15), 1, dice.int(1, maxHeight));
  }
}

export function createAtlas(seed = 7351) {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS.across * S;
  canvas.height = ATLAS.down * S;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const dice = makeDice(seed ^ 0xa71a5);

  paintTile(ctx, TILE.turfTop, dice, [104, 158, 66], 0.34, (c, ox, oy, r) => {
    for (let i = 0; i < 16; i++) {
      const x = ox + r.int(0, 15);
      const y = oy + r.int(0, 15);
      dot(c, x, y, r.odds(0.5) ? 'rgb(78,126,50)' : 'rgb(132,182,88)');
      if (r.odds(0.3)) dot(c, x, Math.min(oy + 15, y + 1), 'rgb(90,142,60)');
    }
    c.fillStyle = 'rgba(46,90,38,0.5)';
    for (let i = 0; i < 4; i++) c.fillRect(ox + r.int(0, 12), oy + r.int(0, 15), r.int(2, 4), 1);
  });

  paintTile(ctx, TILE.turfSide, dice, [130, 92, 58], 0.3, (c, ox, oy, r) => {
    for (let x = 0; x < 16; x++) {
      const lip = 2 + (r.odds(0.45) ? 1 : 0) + (r.odds(0.2) ? 1 : 0);
      c.fillStyle = x % 4 === 1 ? 'rgb(96,148,60)' : 'rgb(110,166,70)';
      c.fillRect(ox + x, oy, 1, lip);
      if (r.odds(0.3)) dot(c, ox + x, oy + lip, 'rgb(100,154,62)');
    }
    c.fillStyle = 'rgb(86,58,36)';
    for (let i = 0; i < 6; i++) c.fillRect(ox + r.int(0, 15), oy + r.int(5, 15), 1, 1);
  });

  paintTile(ctx, TILE.soil, dice, [128, 88, 55], 0.28, (c, ox, oy, r) => {
    for (let i = 0; i < 12; i++) {
      c.fillStyle = r.odds(0.5) ? 'rgb(104,68,40)' : 'rgb(156,112,74)';
      c.fillRect(ox + r.int(0, 14), oy + r.int(0, 14), r.int(1, 2), r.int(1, 2));
    }
    for (let i = 0; i < 4; i++) dot(c, ox + r.int(0, 15), oy + r.int(0, 15), 'rgb(88,58,36)');
  });

  paintTile(ctx, TILE.rock, dice, [123, 129, 139], 0.2, (c, ox, oy, r) => {
    c.strokeStyle = 'rgb(90,97,109)';
    c.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const x = ox + r.int(1, 11);
      const y = oy + r.int(1, 12);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + r.int(2, 6), y + r.int(0, 3));
      c.stroke();
    }
    for (let i = 0; i < 8; i++) dot(c, ox + r.int(0, 15), oy + r.int(0, 15), 'rgb(156,163,173)');
  });

  paintTile(ctx, TILE.bark, dice, [153, 108, 63], 0.22, (c, ox, oy, r) => {
    for (let x = 0; x < 16; x += 3) {
      c.fillStyle = 'rgb(112,74,42)';
      c.fillRect(ox + x + r.int(0, 1), oy, 1, 16);
    }
    c.fillStyle = 'rgb(188,140,86)';
    for (let i = 0; i < 8; i++) c.fillRect(ox + r.int(0, 15), oy + r.int(0, 15), 1, r.int(1, 4));
  });

  paintTile(ctx, TILE.rings, dice, [177, 133, 81], 0.15, (c, ox, oy, r) => {
    c.strokeStyle = 'rgb(136,94,52)';
    c.lineWidth = 1;
    for (let ring = 2; ring <= 6; ring += 2) {
      c.beginPath();
      c.arc(ox + 8, oy + 8, ring, 0, Math.PI * 2);
      c.stroke();
    }
    dot(c, ox + 8, oy + 8, 'rgb(108,72,38)');
    for (let i = 0; i < 4; i++) dot(c, ox + r.int(0, 15), oy + r.int(0, 15), 'rgb(150,108,62)');
  });

  paintTile(ctx, TILE.foliage, dice, [71, 137, 64], 0.42, (c, ox, oy, r) => {
    for (let i = 0; i < 26; i++) {
      c.fillStyle = r.odds(0.5) ? 'rgb(52,110,52)' : 'rgb(98,170,84)';
      c.fillRect(ox + r.int(0, 14), oy + r.int(0, 14), r.int(1, 2), r.int(1, 2));
    }
    c.fillStyle = 'rgb(36,78,42)';
    for (let i = 0; i < 6; i++) c.fillRect(ox + r.int(0, 15), oy + r.int(0, 15), 1, 1);
  });

  paintTile(ctx, TILE.shard, dice, [22, 100, 120], 0.16, (c, ox, oy, r) => {
    const shards = [
      [3, 11, 4, 3],
      [8, 5, 3, 4],
      [11, 10, 3, 3],
      [6, 8, 2, 2],
    ];
    for (const [x, y, w, h] of shards) {
      c.fillStyle = 'rgb(70,232,246)';
      c.fillRect(ox + x, oy + y, w, h);
      dot(c, ox + x, oy + y, 'rgb(202,255,255)');
      dot(c, ox + x + w - 1, oy + y + h - 1, 'rgb(26,146,178)');
    }
    c.fillStyle = 'rgba(160,255,255,0.5)';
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

/** A tiling sea sheet: long swells with pale crests and dark troughs. */
export function createSeaTexture(seed = 7351) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const dice = makeDice(seed ^ 0x5ea5);
  ctx.fillStyle = '#1d7490';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const swell =
        Math.sin(x * 0.4 + Math.sin(y * 0.23) * 2.0) +
        Math.sin(y * 0.3 + x * 0.12) +
        (dice.draw() - 0.5) * 0.35;
      if (swell > 1.5) ctx.fillStyle = 'rgba(150,226,235,0.5)';
      else if (swell > 1.1) ctx.fillStyle = 'rgba(66,174,196,0.45)';
      else if (swell < -1.55) ctx.fillStyle = 'rgba(9,52,74,0.55)';
      else continue;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(28, 28);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

/** A round, soft dot for block chips and crystal sparks. */
export function createSparkTexture() {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.5, 'rgba(255,255,255,0.85)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}
