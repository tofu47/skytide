// SKYTIDE's hand-in for make.fun's Make Minecraft bounty (Node 22, standard library only).
// Copies the static game/ tree and the screenshots/ beside this file into /output, then writes
// /output/dossier.json with the kit's buildDossier. Deterministic: two runs over the same files
// write the same bytes. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The game itself is plain files under game/ (index.html, src/*.js, vendor/three.min.js); there
// is no build step and no network request.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own limits, so a local run refuses what the gate would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Replace output/<name> with a fresh copy of root/<name>; true when the source exists. */
function handOver(name: 'game' | 'screenshots'): boolean {
  const source = join(root, name);
  if (!existsSync(source)) return false;
  const destination = join(outputDir, name);
  rmSync(destination, { recursive: true, force: true });
  cpSync(source, destination, { recursive: true });
  return true;
}

mkdirSync(outputDir, { recursive: true });
if (!handOver('game')) {
  console.error('SKYTIDE: game/ is missing beside main.ts; nothing to hand in.');
  process.exit(1);
}
handOver('screenshots');

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`SKYTIDE: wrote dossier.json (${dossier.byteLength} bytes) to ${outputDir}`);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`SKYTIDE: buildDossier refused this entry: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
