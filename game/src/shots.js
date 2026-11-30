// The four poses the screenshots are taken from, kept beside the game so the exact framing is
// reproducible: ?shot=title | day | flip | sky&seed=7351. The real scene is built and rendered;
// nothing here draws a fake frame. main.js reads the query and calls game.prepareShot().

export const SHOTS = [
  {
    name: '1-title.jpg',
    query: '?shot=title&seed=7351',
    note: 'Title screen over the live island and its floating isles.',
  },
  {
    name: '2-mining.jpg',
    query: '?shot=day&seed=7351',
    note: 'Daytide: a built stone stair, a freshly broken block, the HUD and its flip countdown.',
  },
  {
    name: '3-flip.jpg',
    query: '?shot=flip&seed=7351',
    note: 'DUSKFALL: the world has rolled over and gravity is pulling the player up.',
  },
  {
    name: '4-isles.jpg',
    query: '?shot=sky&seed=7351',
    note: 'NIGHTTIDE: standing on an isle underside, a placed bridge and Skycrystal ore in reach.',
  },
];
