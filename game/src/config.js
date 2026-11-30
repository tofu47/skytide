// Every number SKYTIDE is tuned by: the world's size, its six block kinds, the sky-tide cycle,
// the player's body, and the palette the textures and sky are painted from. Blocks are the unit
// of length, seconds the unit of time, and y grows upward (except while the tide has it reversed).

export const TITLE = 'SKYTIDE';

/** The voxel grid: a square sea with one island, and room overhead for the floating isles. */
export const WORLD = { sx: 96, sy: 96, sz: 96, sea: 8 };
export const CHUNK = 16;
export const SPAWN = { x: 48, z: 48 };

/** The sky tide: a 3 minute cycle, 2:30 of day, :20 of DUSKFALL warning, :30 of inverted sky. */
export const TIDE = {
  cycle: 180,
  day: 150,
  night: 30,
  warn: 20,
  ceiling: 84,
  void: 0,
  warningBell: 20,
};

/** Six block kinds and the one empty cell. */
export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const WOOD = 4;
export const LEAF = 5;
export const CRYSTAL = 6;

export const BLOCKS = [
  { id: AIR, name: 'Air', solid: false, color: '#000000' },
  { id: GRASS, name: 'Grass', solid: true, color: '#6fa845' },
  { id: DIRT, name: 'Dirt', solid: true, color: '#8a5a37' },
  { id: STONE, name: 'Stone', solid: true, color: '#7c8290' },
  { id: WOOD, name: 'Wood', solid: true, color: '#a0713f' },
  { id: LEAF, name: 'Leaf', solid: true, color: '#4f9447' },
  { id: CRYSTAL, name: 'Skycrystal', solid: true, glow: true, color: '#62f2ff' },
];

/** Hotbar order, keys 1 to 6. */
export const HOTBAR = [GRASS, DIRT, STONE, WOOD, LEAF, CRYSTAL];

/** Starting pack: enough to build a stairway skyward before the first flip. */
export const STARTING_PACK = { [GRASS]: 8, [DIRT]: 24, [STONE]: 12, [WOOD]: 10, [LEAF]: 4, [CRYSTAL]: 0 };

export const PLAYER = {
  half: 0.3,
  height: 1.72,
  eye: 1.58,
  speed: 5.4,
  accel: 26,
  jump: 8.4,
  gravity: 24,
  terminal: 34,
  reach: 6.2,
  mouse: 0.0022,
};

/** A run's scoring: a mined crystal, and each new metre of the highest block placed. */
export const SCORE = { crystal: 100, high: 25, winCrystals: 12, hearts: 3 };

/** The flip's own timings, in seconds. */
export const FLIP = { roll: 1.5, settle: 2.4, warnBell: 20 };

/** Texture atlas: eight 16x16 tiles in a 4x2 sheet. */
export const TILE = {
  grassTop: 0,
  grassSide: 1,
  dirt: 2,
  stone: 3,
  woodSide: 4,
  woodTop: 5,
  leaf: 6,
  crystal: 7,
};
export const ATLAS = { cols: 4, rows: 2, px: 16 };

/** Face brightness, faked with vertex colours so the flat lit blocks read as cubes. */
export const SHADE = { px: 0.82, nx: 0.72, py: 1.0, ny: 0.55, pz: 0.9, nz: 0.76 };

export const COLORS = {
  dayTop: '#5aa8e8',
  dayBottom: '#cfe8ef',
  duskTop: '#2b3a72',
  duskBottom: '#f28b57',
  nightTop: '#120c2c',
  nightBottom: '#4a2c62',
  sea: '#1a6b86',
  deep: '#0a2f44',
  fogDay: '#b9dce6',
  fogNight: '#3a2450',
  sun: '#fff1c4',
  moon: '#bfe4ff',
  crystal: '#62f2ff',
};
