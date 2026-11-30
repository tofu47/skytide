// Deterministic randomness for the one seeded world: a small PRNG (mulberry32), a string hash,
// smooth value noise and fractal sums of it. No Math.random anywhere the world is built, so
// ?seed=N always grows the same island, sky isles and ore.

export function createRandom(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + next() * (hi - lo),
    int: (lo, hi) => Math.floor(lo + next() * (hi - lo + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
  };
}

export function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);

/** Smooth value noise in [0,1]; `scale` is cells across the whole 0..1 input range. */
export function noise2(x, y, scale, seed) {
  const px = x * scale;
  const py = y * scale;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const fx = smooth(px - x0);
  const fy = smooth(py - y0);
  const a = hash2(x0, y0, seed);
  const b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed);
  const d = hash2(x0 + 1, y0 + 1, seed);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/** Fractal noise: `octaves` sums, each half the strength and twice the detail. */
export function fbm2(x, y, baseScale, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let scale = baseScale;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x, y, scale, seed + i * 1013) * amp;
    norm += amp;
    amp *= 0.5;
    scale *= 2;
  }
  return sum / norm;
}
