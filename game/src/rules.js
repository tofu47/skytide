// SKYTIDE's numbers in one place. A block is the unit of length and a second the unit of time.
// The world is a 96-cube of cells: an island around the middle at sea level, and sky isles
// overhead. The tide clock is three minutes long, with the last twenty seconds of day a warning.

export const GAME_NAME = 'SKYTIDE';

export const FIELD = {
  width: 96,
  height: 96,
  depth: 96,
  sea: 8,
  slice: 16,
  hub: 48,
};

export const TIDE = {
  span: 180,
  daylight: 150,
  nightfall: 30,
  alert: 20,
  firstRunPhase: 100, // the opening run meets its first flip after 50 seconds
  cloudCeiling: 88,
  abyss: 1,
};

export const NOTHING = 0;
export const TURF = 1;
export const SOIL = 2;
export const ROCK = 3;
export const TIMBER = 4;
export const FOLIAGE = 5;
export const SHARD = 6;

export const KINDS = [
  null,
  { id: TURF, title: 'Turf', solid: true, hue: '#6fa845' },
  { id: SOIL, title: 'Soil', solid: true, hue: '#8a5a37' },
  { id: ROCK, title: 'Rock', solid: true, hue: '#7c8290' },
  { id: TIMBER, title: 'Timber', solid: true, hue: '#a0713f' },
  { id: FOLIAGE, title: 'Foliage', solid: true, hue: '#4f9447' },
  { id: SHARD, title: 'Skycrystal', solid: true, hue: '#62f2ff', lit: true },
];

export const BELT = [TURF, SOIL, ROCK, TIMBER, FOLIAGE, SHARD];

export const STOCK = { [TURF]: 8, [SOIL]: 24, [ROCK]: 12, [TIMBER]: 10, [FOLIAGE]: 4, [SHARD]: 0 };

export const BODY = {
  edge: 0.3,
  tall: 1.72,
  eyes: 1.58,
  stride: 5.4,
  grip: 26,
  hop: 8.4,
  pull: 24,
  maxFall: 34,
  reach: 6.2,
  aim: 0.0022,
};

export const GOAL = { shardScore: 100, heightScore: 25, shardsToWin: 12, hearts: 3 };

// The atlas is eight 16-pixel tiles: four across, two down.
export const TILE = {
  turfTop: 0,
  turfSide: 1,
  soil: 2,
  rock: 3,
  bark: 4,
  rings: 5,
  foliage: 6,
  shard: 7,
};
export const ATLAS = { across: 4, down: 2, size: 16 };

// Each cube face has its own brightness so a flat-shaded block still reads as a solid.
export const FACELIGHT = { east: 0.84, west: 0.7, up: 1.0, down: 0.56, south: 0.92, north: 0.74 };

export const HORIZON = {
  dayHigh: '#5aa8e8',
  dayLow: '#cfe8ef',
  duskHigh: '#2b3a72',
  duskLow: '#f28b57',
  nightHigh: '#120c2c',
  nightLow: '#4a2c62',
  sea: '#1a6b86',
  trench: '#0a2f44',
  fogDay: '#b9dce6',
  fogNight: '#3a2450',
  sun: '#fff1c4',
  moon: '#bfe4ff',
  shard: '#62f2ff',
};
