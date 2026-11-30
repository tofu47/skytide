// The rules of a SKYTIDE run. A three-minute tide: 2:30 of day, the last :20 a DUSKFALL warning,
// then :30 with the sky upside down and gravity pulling upward. Mine Skycrystal from the floating
// isles, build higher than you ever have, keep three hearts, and bring home twelve crystals.
import {
  FIELD,
  TIDE,
  BODY,
  GOAL,
  NOTHING,
  TURF,
  SOIL,
  ROCK,
  TIMBER,
  SHARD,
  BELT,
  STOCK,
} from './rules.js';
import { VoxelField } from './voxel.js';
import { Walker } from './walker.js';
import { Atmosphere } from './atmosphere.js';
import { Sparks } from './sparks.js';

const OPENING_YAW = Math.PI * 0.15;

export class Director {
  constructor({ scene, camera, atlas, synth, overlay, seed, onEnd }) {
    this.scene = scene;
    this.camera = camera;
    this.synth = synth;
    this.overlay = overlay;
    this.seed = seed;
    this.onEnd = onEnd;
    this.realTime = 0;
    this.mode = 'title';
    this.roll = 0;
    this.titleAngle = 0.6;
    this.mineCooldown = 0;
    this.placeCooldown = 0;
    this.target = null;
    this.shotMode = false;

    this.field = new VoxelField(scene, atlas);
    this.walker = new Walker(this.field);
    this.atmosphere = new Atmosphere(scene);
    this.sparks = new Sparks(scene);

    const frameGeometry = new THREE.BoxGeometry(1.004, 1.004, 1.004);
    this.highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(frameGeometry),
      new THREE.LineBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.9 }),
    );
    this.highlight.visible = false;
    this.highlight.renderOrder = 2;
    scene.add(this.highlight);

    this.lantern = new THREE.PointLight(0xbcefff, 0, 30, 1.5);
    scene.add(this.lantern);

    this.run = this.freshRun();
    this.field.generate(seed);
    this.placeAtHub();
    this.syncCamera(0);
    this.atmosphere.update(this.run.phase, 0, 0, camera);
  }

  freshRun() {
    return {
      // The opening run starts 50 seconds before its first DUSKFALL, so the twist lands in
      // minute one; every later tide is the full three minutes.
      phase: TIDE.firstRunPhase,
      night: false,
      shards: 0,
      score: 0,
      hearts: GOAL.hearts,
      selected: 0,
      bag: { ...STOCK },
      topBuild: 0,
      flash: 0,
      shake: 0,
      hurt: 0,
      hurtCooldown: 0,
      warnStage: 0,
      pilotName: this.overlay.pilotName,
    };
  }

  get state() {
    return {
      ...this.run,
      altitude: Math.max(0, this.walker.y),
      highestPlaced: this.run.topBuild,
    };
  }

  placeAtHub() {
    const top = Math.max(0, this.field.topAt(FIELD.hub, FIELD.hub, 30));
    this.walker.reset(FIELD.hub + 0.5, top + 1.02, FIELD.hub + 0.5, OPENING_YAW);
    this.run.topBuild = top + 1;
  }

  startRun() {
    this.field.generate(this.seed);
    this.sparks.clear();
    this.run = this.freshRun();
    this.placeAtHub();
    this.roll = 0;
    this.target = null;
    this.highlight.visible = false;
    this.mode = 'play';
    this.syncCamera(0);
    this.overlay.showScreen(null);
    this.overlay.beginHint();
    this.overlay.notice('FIRST FLIP IN 0:50 — BUILD HIGH, THEN FALL UP', 'info', 4.2);
    this.synth.boot();
  }

  pause() {
    if (this.mode !== 'play') return;
    this.mode = 'paused';
    this.overlay.showScreen('pause');
  }

  resume() {
    if (this.mode !== 'paused') return;
    this.mode = 'play';
    this.overlay.showScreen(null);
    this.overlay.beginHint();
  }

  toTitle() {
    this.mode = 'title';
    this.run.night = false;
    this.roll = 0;
    this.overlay.stageTitle();
  }

  update(dt, input) {
    this.realTime += dt;
    if (this.mode === 'title') {
      this.updateTitle(dt);
      return;
    }
    if (this.mode !== 'play') {
      this.atmosphere.update(this.run.phase, 0, this.realTime, this.camera);
      return;
    }

    const run = this.run;
    run.phase += dt;
    if (!run.night && run.phase >= TIDE.daylight) {
      run.night = true;
      this.onFlip();
    }
    if (run.night && run.phase >= TIDE.span) {
      run.phase -= TIDE.span;
      run.night = false;
      this.onSunrise();
    }

    const night = run.night;
    const targetRoll = night ? Math.PI : 0;
    const rollStep = dt * 2.1;
    if (this.roll < targetRoll) this.roll = Math.min(targetRoll, this.roll + rollStep);
    else if (this.roll > targetRoll) this.roll = Math.max(targetRoll, this.roll - rollStep);

    run.flash = Math.max(0, run.flash - dt * 1.6);
    run.hurt = Math.max(0, run.hurt - dt * 2.2);
    run.shake = Math.max(0, run.shake - dt * 2.8);
    run.hurtCooldown = Math.max(0, run.hurtCooldown - dt);
    this.mineCooldown = Math.max(0, this.mineCooldown - dt);
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);

    // Mouse look. Rolled upside down, the vertical axis is reversed so the mouse still feels right.
    const look = input.takeLook();
    if (look.x !== 0 || look.y !== 0) this.walker.look(look.x, look.y, night);

    this.walker.step(dt, input.move(), input.takeJump(), night ? 1 : -1);

    const slot = input.takeSlot();
    if (slot >= 0) run.selected = slot;

    this.findTarget();
    if (input.left && this.mineCooldown <= 0) {
      this.mine();
      this.mineCooldown = 0.24;
    }
    input.takeMineEdge();
    if (input.right && this.placeCooldown <= 0) {
      this.place();
      this.placeCooldown = 0.28;
    }
    input.takePlaceEdge();

    this.checkVoid();
    this.warnTide();
    this.sparks.update(dt, night ? 1 : -1);

    if (this.walker.standing) {
      const walking = Math.abs(this.walker.vx) + Math.abs(this.walker.vz);
      if (walking > 3 && Math.random() < dt * 6) {
        this.sparks.burst(
          Math.floor(this.walker.x - 0.5),
          Math.floor(this.walker.y - 0.05),
          Math.floor(this.walker.z - 0.5),
          TURF,
          3,
          night ? 1 : -1,
          0.5,
        );
      }
    }

    this.lantern.position.set(this.walker.x, this.walker.y + BODY.eyes, this.walker.z);
    this.lantern.intensity = night ? 2.2 : 0;
    this.syncCamera(dt);
    this.atmosphere.update(run.phase, run.flash, this.realTime, this.camera);
  }

  updateTitle(dt) {
    this.titleAngle += dt * 0.055;
    const distance = 78;
    const cameraX = FIELD.hub + Math.cos(this.titleAngle) * distance;
    const cameraZ = FIELD.hub + Math.sin(this.titleAngle) * distance;
    this.camera.position.set(cameraX, 50 + Math.sin(this.titleAngle * 0.7) * 4, cameraZ);
    this.camera.lookAt(FIELD.hub, 30, FIELD.hub);
    this.camera.rotation.z = 0;
    this.atmosphere.update(48, 0, this.realTime, this.camera);
  }

  /** The eye-level camera, rolled as the sky turns, with a small shake when hurt. */
  syncCamera(dt) {
    if (this.mode === 'title') {
      this.updateTitle(dt);
      return;
    }
    const shake = this.run.shake;
    const shakeX = shake > 0 ? Math.sin(this.realTime * 90) * shake * 0.18 : 0;
    const shakeY = shake > 0 ? Math.cos(this.realTime * 71) * shake * 0.18 : 0;
    this.walker.placeCamera(this.camera, this.roll, shakeX, shakeY);
  }

  findTarget() {
    const eye = {
      x: this.walker.x,
      y: this.walker.y + BODY.eyes,
      z: this.walker.z,
    };
    const hit = this.field.march(eye, this.walker.forward(), BODY.reach);
    this.target = hit.found ? hit : null;
    if (hit.found) {
      this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      this.highlight.visible = true;
    } else {
      this.highlight.visible = false;
    }
  }

  mine() {
    const hit = this.target;
    if (!hit) return;
    const kind = this.field.get(hit.x, hit.y, hit.z);
    if (kind === NOTHING) return;
    this.field.set(hit.x, hit.y, hit.z, NOTHING);
    this.field.flush();
    this.highlight.visible = false;

    if (kind === SHARD) {
      this.run.bag[SHARD] = Math.min(99, (this.run.bag[SHARD] ?? 0) + 1);
      const fresh = this.field.claimOre(hit.x, hit.y, hit.z);
      if (fresh) {
        this.run.shards += 1;
        this.run.score += GOAL.shardScore;
        this.synth.breakBlock(kind, true);
        this.overlay.notice(
          `SKYCRYSTAL +${GOAL.shardScore}  ·  ${this.run.shards} / ${GOAL.shardsToWin}`,
          'crystal',
          2.2,
        );
        this.run.flash = Math.max(this.run.flash, 0.22);
        if (this.run.shards >= GOAL.shardsToWin) this.win();
      } else {
        this.synth.breakBlock(kind, false);
        this.overlay.notice('PLACED SHARD RECLAIMED', 'info', 1.6);
      }
    } else {
      this.run.bag[kind] = Math.min(99, (this.run.bag[kind] ?? 0) + 1);
      this.synth.breakBlock(kind, false);
      this.overlay.notice(`+1 ${this.field.titleOf(kind).toUpperCase()}`, 'info', 1.2);
    }
    this.sparks.burst(hit.x, hit.y, hit.z, kind, 16, this.run.night ? 1 : -1);
  }

  place() {
    const hit = this.target;
    if (!hit) return;
    const kind = BELT[this.run.selected];
    if ((this.run.bag[kind] ?? 0) <= 0) {
      this.overlay.notice(`NO ${this.field.titleOf(kind).toUpperCase()} LEFT`, 'warn', 1.4);
      this.synth.click();
      return;
    }
    const cellX = hit.x + hit.nx;
    const cellY = hit.y + hit.ny;
    const cellZ = hit.z + hit.nz;
    if (!this.field.inside(cellX, cellY, cellZ) || this.field.get(cellX, cellY, cellZ) !== NOTHING) return;
    if (this.walker.wouldStandIn(cellX, cellY, cellZ)) {
      this.overlay.notice('TOO CLOSE TO BUILD THERE', 'warn', 1.4);
      return;
    }
    this.field.set(cellX, cellY, cellZ, kind);
    this.field.flush();
    this.run.bag[kind] -= 1;
    this.sparks.burst(cellX, cellY, cellZ, kind, 6, this.run.night ? 1 : -1, 1.2);
    this.synth.build();
    if (cellY > this.run.topBuild) {
      const bonus = Math.max(1, cellY - this.run.topBuild) * GOAL.heightScore;
      this.run.score += bonus;
      this.run.topBuild = cellY;
      this.overlay.notice(`HIGH BUILD +${bonus}`, 'high', 1.8);
    }
  }

  checkVoid() {
    if (this.run.hurtCooldown > 0) return;
    if (!this.run.night && this.walker.y < TIDE.abyss) {
      this.hurt('THE SEA BELOW');
    } else if (this.run.night && this.walker.y > TIDE.cloudCeiling) {
      this.hurt('LOST TO THE SKY');
    }
  }

  hurt(reason) {
    this.run.hearts -= 1;
    this.run.hurtCooldown = 1.6;
    this.run.shake = 0.8;
    this.run.hurt = 1;
    this.synth.hurt();
    this.overlay.flashHurt();
    if (this.run.hearts <= 0) {
      this.lose(reason);
      return;
    }
    this.overlay.notice(`${reason} — ${this.run.hearts} HEART${this.run.hearts === 1 ? '' : 'S'} LEFT`, 'warn', 2.4);
    this.respawn();
  }

  respawn() {
    if (this.run.night) {
      let nearest = this.field.isles[0];
      let best = Infinity;
      for (const isle of this.field.isles) {
        const apart = Math.hypot(isle.x - this.walker.x, isle.z - this.walker.z);
        if (apart < best) {
          best = apart;
          nearest = isle;
        }
      }
      this.walker.reset(
        nearest.x + 0.5,
        nearest.y - Math.ceil(nearest.ry) - 4,
        nearest.z + 0.5,
        this.walker.yaw,
      );
    } else {
      this.placeAtHub();
    }
  }

  onFlip() {
    this.run.flash = 1;
    this.run.shake = 0.5;
    this.run.warnStage = 0;
    this.synth.tideFlip();
    this.overlay.notice('THE SKY FLIPS — FALL UP!', 'flip', 3.4);
  }

  onSunrise() {
    this.run.warnStage = 0;
    this.run.flash = 0.5;
    this.synth.tideFlip();
    this.synth.chime(4);
    this.overlay.notice('SUNRISE — GRAVITY RETURNS', 'sunrise', 3.2);
  }

  warnTide() {
    if (this.run.night) return;
    const remaining = TIDE.daylight - this.run.phase;
    const marks = [20, 10, 5];
    let stage = 0;
    for (let i = 0; i < marks.length; i++) if (remaining <= marks[i]) stage = i + 1;
    if (stage > this.run.warnStage) {
      this.run.warnStage = stage;
      this.synth.chime(stage === 3 ? 0 : 5);
      if (stage === 1) this.overlay.notice('DUSKFALL — 20 SECONDS, BUILD HIGH', 'warn', 3.2);
      else if (stage === 2) this.overlay.notice('GRAVITY FLIPS IN 10', 'warn', 2.4);
      else this.overlay.notice('BRACE — 5 SECONDS', 'warn', 1.8);
    }
  }

  win() {
    this.mode = 'won';
    this.synth.victory();
    this.run.score += 1000;
    this.overlay.saveBest(this.run.score);
    this.overlay.showWin(this.state);
    this.onEnd?.('won');
  }

  lose(reason) {
    this.mode = 'lost';
    this.synth.defeat();
    this.overlay.saveBest(this.run.score);
    this.overlay.showOver(this.state);
    this.overlay.notice(reason, 'warn', 2.4);
    this.onEnd?.('lost');
  }

  // ---- screenshots: real game states posed for the camera, nothing drawn twice ----

  prepareShot(name) {
    this.shotMode = true;
    this.field.generate(this.seed);
    this.sparks.clear();
    this.run = this.freshRun();
    this.roll = 0;
    this.target = null;
    this.highlight.visible = false;
    this.overlay.showScreen(name === 'title' ? 'title' : null);

    if (name === 'title') {
      this.mode = 'title';
      this.overlay.stageTitle();
      this.run.phase = 52;
      this.titleAngle = 2.3;
      this.updateTitle(0);
      this.atmosphere.update(this.run.phase, 0, 0, this.camera);
      return;
    }

    this.mode = 'play';
    this.overlay.hideHint();

    if (name === 'day') {
      this.placeAtHub();
      this.run.phase = 44;
      this.run.shards = 2;
      this.run.score = 275;
      this.run.selected = 2;
      const yaw = 0.16;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const bx = Math.round(FIELD.hub + fx * 8);
      const bz = Math.round(FIELD.hub + fz * 8);
      const base = this.field.topAt(bx, bz, 30);
      for (let dx = 0; dx <= 1; dx++) {
        for (let dz = 0; dz <= 1; dz++) {
          for (let level = 1; level <= 4; level++) {
            const kind = level === 1 ? SOIL : level <= 3 ? ROCK : TIMBER;
            this.field.set(bx + dx, base + level, bz + dz, kind);
          }
        }
      }
      this.field.set(bx, base + 5, bz, SHARD);
      this.field.flush();
      this.run.topBuild = base + 5;

      // A bright ore seam on the underside of the low isle ahead, so the goal reads from here.
      const isle = this.field.isles[1];
      for (let x = isle.x - 6; x <= isle.x + 6; x++) {
        for (let z = isle.z + 3; z <= isle.z + 6; z++) {
          for (let y = isle.y + 2; y >= isle.y - 8; y--) {
            if (this.field.solid(x, y, z)) {
              if ((x + z) % 3 === 0) this.field.set(x, y, z, SHARD);
              break;
            }
          }
        }
      }
      this.field.flush();

      const top = this.field.topAt(FIELD.hub, FIELD.hub, 30);
      this.walker.reset(FIELD.hub + 0.5, top + 1.02, FIELD.hub + 0.5, yaw);
      // A mined opening through the lookout's near face, with the chips still in the air.
      this.field.set(bx, base + 3, bz + 1, NOTHING);
      this.field.set(bx + 1, base + 3, bz + 1, NOTHING);
      this.field.set(bx, base + 3, bz, NOTHING);
      this.field.flush();

      this.walker.pitch = 0.02;
      this.overlay.notice('ROCK +1', 'info', 3);
      this.sparks.burst(bx, base + 3, bz + 1, ROCK, 26, -1, 2.6);
      this.sparks.burst(bx + 1, base + 3, bz + 1, ROCK, 18, -1, 2.6);
      this.sparks.update(0.1, -1);
      this.findTarget();
      this.syncCamera(0);
      this.atmosphere.update(this.run.phase, 0, this.realTime, this.camera);
      return;
    }

    if (name === 'flip') {
      this.run.phase = TIDE.daylight + 7.5;
      this.run.night = true;
      this.roll = Math.PI * 0.82;
      this.run.hearts = 2;
      this.run.shards = 4;
      this.run.score = 640;
      this.run.topBuild = 34;
      this.walker.reset(FIELD.hub + 0.5, 26, 58, 0.03);
      this.walker.pitch = 0.42;
      this.walker.vy = 8;

      const isle = this.field.isles[0];
      for (let x = isle.x - 5; x <= isle.x + 5; x++) {
        for (let z = isle.z; z <= isle.z + 2; z++) {
          for (let y = isle.y - 6; y <= isle.y + 2; y++) {
            if (this.field.solid(x, y, z)) {
              if ((x + y) % 2 === 0) this.field.set(x, y, z, SHARD);
              break;
            }
          }
        }
      }
      this.field.flush();
      for (let i = 0; i < 4; i++) {
        this.sparks.burst(FIELD.hub + i - 2, 25 - i * 1.5, 39 - i, SHARD, 9, 1, 2.2);
      }
      this.sparks.update(0.16, 1);
      this.lantern.position.set(this.walker.x, this.walker.y + BODY.eyes, this.walker.z);
      this.lantern.intensity = 1.5;
      this.overlay.notice('THE SKY FLIPS — FALL UP!', 'flip', 5);
      this.syncCamera(0);
      this.atmosphere.update(this.run.phase, 0, 3.4, this.camera);
      return;
    }

    if (name === 'sky') {
      const isle = this.field.isles[1];
      this.run.phase = TIDE.daylight + 11;
      this.run.night = true;
      this.roll = Math.PI;
      this.run.hearts = 2;
      this.run.shards = 7;
      this.run.score = 1290;

      let rimY = isle.y - 2;
      for (let y = isle.y - isle.ry - 8; y <= isle.y; y++) {
        if (this.field.solid(isle.x, y, isle.z + 4)) {
          rimY = y;
          break;
        }
      }
      for (let i = 0; i <= 5; i++) {
        const kind = i === 5 ? SHARD : i % 2 === 0 ? ROCK : SOIL;
        this.field.set(isle.x, rimY, isle.z + 4 + i, kind);
        this.field.set(isle.x + 1, rimY, isle.z + 4 + i, SHARD);
      }
      for (let x = isle.x - 5; x <= isle.x + 5; x++) {
        for (let y = isle.y - isle.ry - 6; y <= isle.y; y++) {
          if (this.field.solid(x, y, isle.z + 4)) {
            if ((x + y) % 2 === 0) this.field.set(x, y, isle.z + 4, SHARD);
            break;
          }
        }
      }
      this.field.flush();
      this.run.topBuild = rimY;
      this.run.selected = 5;
      this.walker.reset(isle.x + 0.5, 22, isle.z + 18, 0.04);
      this.walker.pitch = 0.55;
      this.overlay.notice('SKYCRYSTAL +100 · HIGH BUILD +50', 'crystal', 4);
      this.sparks.burst(isle.x, rimY - 0.4, isle.z + 9, SHARD, 18, 1, 2.2);
      this.sparks.update(0.1, 1);
      this.lantern.position.set(this.walker.x, this.walker.y + BODY.eyes, this.walker.z);
      this.lantern.intensity = 2.6;
      this.findTarget();
      this.syncCamera(0);
      this.atmosphere.update(this.run.phase, 0, 8.2, this.camera);
      return;
    }

    this.placeAtHub();
    this.run.phase = 30;
    this.syncCamera(0);
    this.atmosphere.update(this.run.phase, 0, 0, this.camera);
  }
}
