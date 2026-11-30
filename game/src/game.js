// The rules of a SKYTIDE run. A three minute tide: 2:30 of day, the last :20 a DUSKFALL warning,
// then :30 with the sky over and gravity pulling up. Mine Skycrystal from the floating isles,
// build higher than you ever have, keep three hearts, and reach twelve crystals for SKYMASTER.
import { AIR, CRYSTAL, DIRT, PLAYER, SCORE, SPAWN, STONE, TIDE, WOOD } from './config.js';
import { VoxelWorld } from './world.js';
import { Player } from './player.js';
import { Sky } from './sky.js';
import { Particles } from './particles.js';
import { STARTING_PACK, HOTBAR } from './config.js';

const SPAWN_YAW = Math.PI * 0.15;

export class Game {
  constructor({ scene, camera, atlas, synth, hud, seed, onEnd }) {
    this.scene = scene;
    this.camera = camera;
    this.synth = synth;
    this.hud = hud;
    this.seed = seed;
    this.onEnd = onEnd;
    this.realTime = 0;
    this.mode = 'title';
    this.world = new VoxelWorld(scene, atlas);
    this.player = new Player(this.world);
    this.sky = new Sky(scene);
    this.particles = new Particles(scene);
    this.roll = 0;
    this.titleAngle = 0.6;
    this.mineCd = 0;
    this.placeCd = 0;
    this.target = null;
    this.shotMode = false;
    this.run = this.freshRun();

    const geometry = new THREE.BoxGeometry(1.004, 1.004, 1.004);
    this.highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry),
      new THREE.LineBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.9 }),
    );
    this.highlight.visible = false;
    this.highlight.renderOrder = 2;
    scene.add(this.highlight);

    // A soft cyan lantern so the underside of an isle is readable during the nighttide.
    this.lantern = new THREE.PointLight(0xbcefff, 0, 30, 1.5);
    scene.add(this.lantern);

    this.world.generate(seed);
    this.placePlayerAtSpawn();
    this.syncCamera(0);
    this.sky.update(this.run.phase, 0, 0, camera);
  }

  freshRun() {
    return {
      // A run opens 50 seconds before its first DUSKFALL, so the twist lands inside minute one;
      // every tide after that is the full three minutes.
      phase: TIDE.day - 50,
      night: false,
      crystals: 0,
      score: 0,
      hearts: SCORE.hearts,
      selected: 0,
      inventory: { ...STARTING_PACK },
      highestPlaced: 0,
      cycle: 1,
      hurtCd: 0,
      damage: 0,
      flash: 0,
      shake: 0,
      warnStage: 0,
      playerName: this.hud.playerName,
    };
  }

  placePlayerAtSpawn() {
    const top = Math.max(0, this.world.groundTop(SPAWN.x, SPAWN.z));
    this.player.reset(SPAWN.x + 0.5, top + 1.02, SPAWN.z + 0.5, SPAWN_YAW);
    this.run.highestPlaced = top + 1;
  }

  get state() {
    return { ...this.run, height: Math.max(0, this.player.y), highestPlaced: this.run.highestPlaced };
  }

  startRun() {
    this.world.generate(this.seed);
    this.particles.clear();
    this.run = this.freshRun();
    this.placePlayerAtSpawn();
    this.roll = 0;
    this.target = null;
    this.highlight.visible = false;
    this.mode = 'play';
    this.syncCamera(0);
    this.hud.showScreen(null);
    this.hud.startHints();
    this.hud.toast('FIRST FLIP IN 0:50 — BUILD HIGH, THEN FALL UP', 'info', 4.2);
    this.synth.ensure();
  }

  pause() {
    if (this.mode !== 'play') return;
    this.mode = 'paused';
    this.hud.showScreen('pause');
  }

  resume() {
    if (this.mode !== 'paused') return;
    this.mode = 'play';
    this.hud.showScreen(null);
    this.hud.startHints();
  }

  toTitle() {
    this.mode = 'title';
    this.run.night = false;
    this.roll = 0;
    this.hud.stageTitle();
  }

  update(dt, input) {
    this.realTime += dt;
    if (this.mode === 'title') {
      this.updateTitle(dt);
      return;
    }
    if (this.mode !== 'play') {
      this.sky.update(this.run.phase, 0, this.realTime, this.camera);
      return;
    }

    const run = this.run;
    run.phase += dt;
    if (!run.night && run.phase >= TIDE.day) {
      run.night = true;
      this.onFlip();
    }
    if (run.night && run.phase >= TIDE.cycle) {
      run.phase -= TIDE.cycle;
      run.night = false;
      this.onSunrise();
    }

    const isNight = run.night;
    const targetRoll = isNight ? Math.PI : 0;
    const rollStep = dt * 2.1;
    if (this.roll < targetRoll) this.roll = Math.min(targetRoll, this.roll + rollStep);
    else if (this.roll > targetRoll) this.roll = Math.max(targetRoll, this.roll - rollStep);

    run.flash = Math.max(0, run.flash - dt * 1.6);
    run.damage = Math.max(0, run.damage - dt * 2.2);
    run.shake = Math.max(0, run.shake - dt * 2.8);
    run.hurtCd = Math.max(0, run.hurtCd - dt);
    this.mineCd = Math.max(0, this.mineCd - dt);
    this.placeCd = Math.max(0, this.placeCd - dt);

    // Mouse look. Rolled upside down, the vertical axis is flipped so the mouse still feels right.
    const look = input.takeLook();
    if (look.x !== 0 || look.y !== 0) this.player.look(look.x, look.y, isNight);

    const jump = input.takeJump();
    this.player.update(dt, input.move(), jump, isNight ? -1 : 1);

    const slot = input.takeSlot();
    if (slot >= 0) run.selected = slot;

    this.findTarget();
    if (input.left && this.mineCd <= 0) {
      this.mine();
      this.mineCd = 0.24;
    }
    input.takeMineEdge();
    if (input.right && this.placeCd <= 0) {
      this.place();
      this.placeCd = 0.28;
    }
    input.takePlaceEdge();

    this.checkVoid();
    this.warnTide();
    this.particles.update(dt, isNight ? -1 : 1);

    if (this.player.onGround) {
      const walk = Math.abs(this.player.vx) + Math.abs(this.player.vz);
      if (walk > 3 && Math.random() < dt * 6) {
        this.particles.burst(this.player.x - 0.5, this.player.y - 0.05, this.player.z - 0.5, 3, 1, isNight ? -1 : 1, 0.5);
      }
    }

    this.lantern.position.set(this.player.x, this.player.y + PLAYER.eye, this.player.z);
    this.lantern.intensity = isNight ? 2.2 : 0;
    this.syncCamera(dt);
    this.sky.update(run.phase, run.flash, this.realTime, this.camera);
  }

  updateTitle(dt) {
    this.titleAngle += dt * 0.055;
    const r = 62;
    const cx = SPAWN.x + Math.cos(this.titleAngle) * r;
    const cz = SPAWN.z + Math.sin(this.titleAngle) * r;
    this.camera.position.set(cx, 39 + Math.sin(this.titleAngle * 0.7) * 5, cz);
    this.camera.lookAt(SPAWN.x, 29, SPAWN.z);
    this.camera.rotation.z = 0;
    this.sky.update(48, 0, this.realTime, this.camera);
  }

  /** The eye-level camera, with a roll that turns the world over and a small damage shake. */
  syncCamera(dt) {
    if (this.mode === 'title') {
      this.updateTitle(dt);
      return;
    }
    const s = this.run.shake;
    const sx = s > 0 ? Math.sin(this.realTime * 90) * s * 0.18 : 0;
    const sy = s > 0 ? Math.cos(this.realTime * 71) * s * 0.18 : 0;
    this.player.applyCamera(this.camera, this.roll, sx, sy);
  }

  /** What block the crosshair is on, within reach; also positions the selection cage. */
  findTarget() {
    const eye = { x: this.player.x, y: this.player.y + PLAYER.eye, z: this.player.z };
    const dir = this.player.forward();
    const hit = this.world.raycast(eye, dir, PLAYER.reach);
    this.target = hit.hit ? hit : null;
    if (hit.hit) {
      this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      this.highlight.visible = true;
    } else {
      this.highlight.visible = false;
    }
  }

  mine() {
    const hit = this.target;
    if (!hit) return;
    const id = this.world.get(hit.x, hit.y, hit.z);
    if (id === AIR) return;
    this.world.set(hit.x, hit.y, hit.z, AIR);
    this.world.flush();
    this.highlight.visible = false;
    const isOre = id === CRYSTAL && this.world.takeCrystal(hit.x, hit.y, hit.z);
    if (id === CRYSTAL) {
      this.run.inventory[CRYSTAL] = Math.min(99, (this.run.inventory[CRYSTAL] ?? 0) + 1);
      if (isOre) {
        this.run.crystals += 1;
        this.run.score += SCORE.crystal;
        this.synth.mine(id, true);
        this.hud.toast(`SKYCRYSTAL +${SCORE.crystal}  ·  ${this.run.crystals} / ${SCORE.winCrystals}`, 'crystal', 2.2);
        this.run.flash = Math.max(this.run.flash, 0.22);
        if (this.run.crystals >= SCORE.winCrystals) this.win();
      } else {
        this.synth.mine(id, false);
        this.hud.toast('PLACED CRYSTAL RECLAIMED', 'info', 1.6);
      }
    } else {
      this.run.inventory[id] = Math.min(99, (this.run.inventory[id] ?? 0) + 1);
      this.synth.mine(id, false);
      this.hud.toast(`+1 ${this.world.blockName(id).toUpperCase()}`, 'info', 1.2);
    }
    this.particles.burst(hit.x, hit.y, hit.z, id, 16, this.run.night ? -1 : 1);
  }

  place() {
    const hit = this.target;
    if (!hit) return;
    const id = HOTBAR[this.run.selected];
    if ((this.run.inventory[id] ?? 0) <= 0) {
      this.hud.toast(`NO ${this.world.blockName(id).toUpperCase()} LEFT`, 'warn', 1.4);
      this.synth.click();
      return;
    }
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    if (!this.world.inside(x, y, z) || this.world.get(x, y, z) !== AIR) return;
    if (this.player.overlapsCell(x, y, z)) {
      this.hud.toast('TOO CLOSE TO BUILD THERE', 'warn', 1.4);
      return;
    }
    this.world.set(x, y, z, id);
    this.world.flush();
    this.run.inventory[id] -= 1;
    this.particles.burst(x, y, z, id, 6, this.run.night ? -1 : 1, 1.2);
    this.synth.place();
    if (y > this.run.highestPlaced) {
      const bonus = Math.max(1, y - this.run.highestPlaced) * SCORE.high;
      this.run.score += bonus;
      this.run.highestPlaced = y;
      this.hud.toast(`HIGH BUILD +${bonus}`, 'high', 1.8);
    }
  }

  checkVoid() {
    if (this.run.hurtCd > 0) return;
    if (!this.run.night && this.player.y < TIDE.void) {
      this.hurt('THE SEA BELOW');
    } else if (this.run.night && this.player.y > TIDE.ceiling) {
      this.hurt('LOST TO THE SKY');
    }
  }

  hurt(reason) {
    this.run.hearts -= 1;
    this.run.hurtCd = 1.6;
    this.run.shake = 0.8;
    this.run.damage = 1;
    this.synth.hurt();
    this.hud.damageFlash();
    if (this.run.hearts <= 0) {
      this.lose(reason);
      return;
    }
    this.hud.toast(`${reason} — ${this.run.hearts} HEART${this.run.hearts === 1 ? '' : 'S'} LEFT`, 'warn', 2.4);
    this.respawn();
  }

  respawn() {
    if (this.run.night) {
      let best = this.world.islands[0];
      let bestD = Infinity;
      for (const isle of this.world.islands) {
        const d = Math.hypot(isle.cx - this.player.x, isle.cz - this.player.z);
        if (d < bestD) {
          bestD = d;
          best = isle;
        }
      }
      const x = best.cx + 0.5;
      const z = best.cz + 0.5;
      this.player.reset(x, best.cy - Math.ceil(best.ry) - 4, z, this.player.yaw);
    } else {
      this.placePlayerAtSpawn();
    }
  }

  onFlip() {
    this.run.flash = 1;
    this.run.shake = 0.5;
    this.run.warnStage = 0;
    this.synth.flip();
    this.hud.toast('THE SKY FLIPS — FALL UP!', 'flip', 3.4);
  }

  onSunrise() {
    this.run.warnStage = 0;
    this.run.flash = 0.5;
    this.synth.flip();
    this.synth.chime(4);
    this.hud.toast('SUNRISE — GRAVITY RETURNS', 'sunrise', 3.2);
  }

  warnTide() {
    if (this.run.night) return;
    const remaining = TIDE.day - this.run.phase;
    const stages = [20, 10, 5];
    let stage = 0;
    for (let i = 0; i < stages.length; i++) if (remaining <= stages[i]) stage = i + 1;
    if (stage > this.run.warnStage) {
      this.run.warnStage = stage;
      const left = stages[stage - 1];
      this.synth.chime(stage === 3 ? 0 : 5);
      if (left === 20) this.hud.toast('DUSKFALL — 20 SECONDS, BUILD HIGH', 'warn', 3.2);
      else if (left === 10) this.hud.toast('GRAVITY FLIPS IN 10', 'warn', 2.4);
      else this.hud.toast('BRACE — 5 SECONDS', 'warn', 1.8);
    }
  }

  win() {
    this.mode = 'won';
    this.synth.win();
    this.run.score += 1000;
    this.hud.saveBest(this.run.score);
    this.hud.showWin(this.state);
    this.onEnd?.('won');
  }

  lose(reason) {
    this.mode = 'lost';
    this.synth.lose();
    this.hud.saveBest(this.run.score);
    this.hud.showOver(this.state);
    this.hud.toast(reason, 'warn', 2.4);
    this.onEnd?.('lost');
  }

  // ---- screenshot staging: real game states, posed for the camera ----

  prepareShot(name) {
    this.shotMode = true;
    this.world.generate(this.seed);
    this.particles.clear();
    this.run = this.freshRun();
    this.roll = 0;
    this.mode = 'play';
    this.hud.showScreen(name === 'title' ? 'title' : null);
    this.mode = name === 'title' ? 'title' : 'play';

    if (name === 'title') {
      this.hud.stageTitle();
      this.run.phase = 52;
      this.titleAngle = 2.3;
      this.updateTitle(0);
      this.sky.update(this.run.phase, 0, 0, this.camera);
      return;
    }

    if (name === 'day') {
      this.placePlayerAtSpawn();
      this.run.phase = 44;
      this.run.crystals = 2;
      this.run.score = 275;
      this.run.selected = 2;
      const top = this.world.groundTop(SPAWN.x, SPAWN.z);
      const yaw = 0.16;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      // A 2x2 lookout of dirt, stone and wood, raised from the ground ahead, with one
      // block freshly knocked out of its face and a Skycrystal set on top.
      const bx = Math.round(SPAWN.x + fx * 8);
      const bz = Math.round(SPAWN.z + fz * 8);
      const base = this.world.groundTop(bx, bz);
      for (let dx = 0; dx <= 1; dx++) {
        for (let dz = 0; dz <= 1; dz++) {
          for (let h = 1; h <= 4; h++) {
            const id = h === 1 ? DIRT : h <= 3 ? STONE : WOOD;
            this.world.set(bx + dx, base + h, bz + dz, id);
          }
        }
      }
      this.world.set(bx, base + 5, bz, CRYSTAL);
      this.world.set(bx + 1, base + 2, bz + 1, AIR);
      this.world.flush();
      this.run.highestPlaced = base + 5;
      // Light the near underside of the big isle ahead, so the goal in the sky reads from here.
      const big = this.world.islands[0];
      for (let x = big.cx - 6; x <= big.cx + 6; x++) {
        for (let z = big.cz + 3; z <= big.cz + 6; z++) {
          for (let y = big.cy - 7; y <= big.cy + 2; y++) {
            if (this.world.isSolid(x, y, z)) {
              if ((x + z) % 3 === 0) this.world.set(x, y, z, CRYSTAL);
              break;
            }
          }
        }
      }
      this.world.flush();
      this.player.reset(SPAWN.x + 0.5, top + 1.02, SPAWN.z + 0.5, yaw);
      this.player.pitch = 0.12;
      this.hud.toast('STONE +1', 'info', 3);
      this.particles.burst(bx + 1, base + 2, bz + 1, STONE, 20, 1, 3.6);
      this.particles.update(0.06, 1);
      this.findTarget();
      this.hud.startHints();
      this.hud.hintTimer = 99;
      this.syncCamera(0);
      this.sky.update(this.run.phase, 0, this.realTime, this.camera);
      return;
    }

    if (name === 'flip') {
      this.run.phase = TIDE.day + 3.2;
      this.run.night = true;
      this.roll = Math.PI * 0.84;
      this.run.flash = 0;
      this.run.hearts = 2;
      this.run.crystals = 4;
      this.run.score = 640;
      this.run.highestPlaced = 34;
      this.player.reset(SPAWN.x + 0.5, 26, 58, 0.03);
      this.player.pitch = 0.42;
      this.player.vy = -12;
      // A bright seam of ore along the near rim, so the isle the tide is lifting you toward reads.
      for (let x = 43; x <= 53; x++) {
        for (let y = 40; y > 30; y--) {
          if (this.world.isSolid(x, y, 33)) {
            this.world.set(x, y, 33, CRYSTAL);
            break;
          }
        }
      }
      this.world.flush();
      this.hud.toast('THE SKY FLIPS — FALL UP!', 'flip', 5);
      for (let i = 0; i < 4; i++) {
        this.particles.burst(SPAWN.x + i - 2, 25 - i * 1.5, 39 - i, CRYSTAL, 9, -1, 2.2);
      }
      this.particles.update(0.16, -1);
      this.lantern.position.set(this.player.x, this.player.y + PLAYER.eye, this.player.z);
      this.lantern.intensity = 1.5;
      this.hud.startHints();
      this.hud.hintTimer = 99;
      this.syncCamera(0);
      this.sky.update(this.run.phase, this.run.flash, 3.4, this.camera);
      return;
    }

    if (name === 'sky') {
      const isle = this.world.islands[0];
      this.run.phase = TIDE.day + 11;
      this.run.night = true;
      this.roll = Math.PI;
      this.run.hearts = 2;
      this.run.crystals = 7;
      this.run.score = 1290;
      // Find the island's lowest solid cell at its centre: that is the underside to stand on.
      let bottom = isle.cy - 2;
      for (let y = isle.cy - Math.ceil(isle.ry) - 8; y <= isle.cy; y++) {
        if (this.world.isSolid(isle.cx, y, isle.cz)) {
          bottom = y;
          break;
        }
      }
      // A stone-and-crystal jetty run out from the south rim: this is the build the tide demands.
      const rimZ = isle.cz + 4;
      let rimY = isle.cy - 2;
      for (let y = isle.cy - Math.ceil(isle.ry) - 8; y <= isle.cy; y++) {
        if (this.world.isSolid(isle.cx, y, rimZ)) {
          rimY = y;
          break;
        }
      }
      for (let i = 0; i <= 5; i++) {
        this.world.set(isle.cx, rimY, rimZ + i, i === 5 ? CRYSTAL : i % 2 === 0 ? STONE : DIRT);
        this.world.set(isle.cx + 1, rimY, rimZ + i, i === 5 ? CRYSTAL : STONE);
      }
      // A visible seam of ore along the south rim, facing the falling player.
      for (let x = isle.cx - 5; x <= isle.cx + 5; x++) {
        for (let y = isle.cy - Math.ceil(isle.ry) - 6; y <= isle.cy; y++) {
          if (this.world.isSolid(x, y, rimZ)) {
            if ((x + y) % 2 === 0) this.world.set(x, y, rimZ, CRYSTAL);
            break;
          }
        }
      }
      this.world.flush();
      this.run.highestPlaced = rimY;
      this.player.reset(isle.cx + 0.5, 22, rimZ + 14, 0.04);
      this.player.pitch = 0.55;
      this.player.onGround = false;
      this.run.selected = 5;
      this.hud.toast('SKYCRYSTAL +100 · HIGH BUILD +50', 'crystal', 4);
      this.hud.startHints();
      this.hud.hintTimer = 99;
      this.particles.burst(isle.cx, rimY - 0.4, rimZ + 5, CRYSTAL, 18, -1, 2.2);
      this.particles.update(0.1, -1);
      this.lantern.position.set(this.player.x, this.player.y + PLAYER.eye, this.player.z);
      this.lantern.intensity = 2.6;
      this.findTarget();
      this.syncCamera(0);
      this.sky.update(this.run.phase, 0, 8.2, this.camera);
      return;
    }

    // Default to a playable-looking day view.
    this.placePlayerAtSpawn();
    this.run.phase = 30;
    this.syncCamera(0);
    this.sky.update(this.run.phase, 0, 0, this.camera);
  }
}
