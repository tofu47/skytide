// Seeded chance. Every hill, tree, sky isle and ore seam is grown from these functions, so a
// link ending in ?seed=1234 always raises the same coast and the same crystals. Math.random is
// left to sparks, where exactness does not matter.

/** mulberry32: a small, fast generator with a caller-chosen starting state. */
export function makeDice(seed) {
  let state = (seed >>> 0) || 0x1f123bb5;
  const draw = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
  return {
    draw,
    float: (low, high) => low + draw() * (high - low),
    int: (low, high) => Math.floor(low + draw() * (high - low + 1)),
    odds: (p) => draw() < p,
    pick: (items) => items[Math.floor(draw() * items.length)],
  };
}

/** A fixed hash for an integer lattice point, in [0,1). */
export function cellHash(ix, iy, salt) {
  let h = Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const smoothstep = (v) => v * v * (3 - 2 * v);

/** One octave of smooth value noise, sampled on a grid of `cells` cells across 0..1. */
export function valueNoise(x, y, cells, salt) {
  const u = x * cells;
  const v = y * cells;
  const iu = Math.floor(u);
  const iv = Math.floor(v);
  const fu = smoothstep(u - iu);
  const fv = smoothstep(v - iv);
  const a = cellHash(iu, iv, salt);
  const b = cellHash(iu + 1, iv, salt);
  const c = cellHash(iu, iv + 1, salt);
  const d = cellHash(iu + 1, iv + 1, salt);
  const upper = a + (b - a) * fu;
  const lower = c + (d - c) * fu;
  return upper + (lower - upper) * fv;
}

/** Several octaves of value noise, each finer and weaker than the last. */
export function terrainNoise(x, y, cells, octaves, salt) {
  let sum = 0;
  let gain = 0.5;
  let total = 0;
  let span = cells;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(x, y, span, salt + o * 4021) * gain;
    total += gain;
    gain *= 0.5;
    span *= 2;
  }
  return sum / total;
}
