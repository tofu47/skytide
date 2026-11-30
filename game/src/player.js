// The player's body: a small box that walks, jumps and falls with whichever way gravity points.
// Collision is resolved one axis at a time against the voxel grid, so a reversed tide can land the
// player on the underside of an island and let them walk there.
import { PLAYER } from './config.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.walkTime = 0;
    this.spawnY = 0;
  }

  reset(x, y, z, yaw = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = yaw;
    this.pitch = 0;
    this.onGround = false;
    this.spawnY = y;
  }

  look(dx, dy, inverted) {
    this.yaw -= dx * PLAYER.mouse;
    this.pitch -= dy * PLAYER.mouse * (inverted ? -1 : 1);
    const limit = Math.PI * 0.495;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
    this.yaw = ((this.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  }

  /** The AABB the body occupies, in world coordinates. */
  bounds(x, y, z) {
    return {
      minX: x - PLAYER.half,
      maxX: x + PLAYER.half,
      minY: y,
      maxY: y + PLAYER.height,
      minZ: z - PLAYER.half,
      maxZ: z + PLAYER.half,
    };
  }

  collides(x, y, z) {
    const b = this.bounds(x, y, z);
    return this.world.boxHits(b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ);
  }

  /** Whether a block cell would intersect the body (used to forbid placing inside yourself). */
  overlapsCell(cx, cy, cz) {
    const b = this.bounds(this.x, this.y, this.z);
    return cx + 1 > b.minX && cx < b.maxX && cy + 1 > b.minY && cy < b.maxY && cz + 1 > b.minZ && cz < b.maxZ;
  }

  /**
   * One fixed step. `move` is {forward, strafe} in [-1,1], `jump` a rising edge, and
   * `upDir` is +1 when the tide is normal (gravity down) and -1 when it has flipped (gravity up).
   */
  update(dt, move, jump, upDir) {
    // `dir` is the direction gravity pulls: down (+1 in y means up, so this is -1) in a normal tide.
    const dir = upDir === 1 ? -1 : 1;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let wishX = 0;
    let wishZ = 0;
    if (move.forward !== 0 || move.strafe !== 0) {
      wishX = -sin * move.forward + cos * move.strafe;
      wishZ = -cos * move.forward - sin * move.strafe;
      const length = Math.hypot(wishX, wishZ) || 1;
      wishX /= length;
      wishZ /= length;
    }
    const targetX = wishX * PLAYER.speed;
    const targetZ = wishZ * PLAYER.speed;
    const blend = 1 - Math.exp(-PLAYER.accel * dt * (this.onGround ? 1 : 0.35));
    this.vx += (targetX - this.vx) * blend;
    this.vz += (targetZ - this.vz) * blend;
    if (Math.abs(this.vx) < 0.001) this.vx = 0;
    if (Math.abs(this.vz) < 0.001) this.vz = 0;

    this.vy += dir * PLAYER.gravity * dt;
    this.vy = Math.max(-PLAYER.terminal, Math.min(PLAYER.terminal, this.vy));
    if (jump && this.onGround) {
      // Jump away from whichever way the tide is pulling.
      this.vy = -dir * PLAYER.jump;
      this.onGround = false;
    }

    // Axis by axis: if a move would enter a block, refuse that axis and stop its velocity.
    const steps = 3;
    const dx = (this.vx * dt) / steps;
    for (let i = 0; i < steps; i++) {
      if (dx !== 0 && !this.collides(this.x + dx, this.y, this.z)) this.x += dx;
      else if (dx !== 0) {
        this.vx = 0;
        break;
      }
    }
    const dz = (this.vz * dt) / steps;
    for (let i = 0; i < steps; i++) {
      if (dz !== 0 && !this.collides(this.x, this.y, this.z + dz)) this.z += dz;
      else if (dz !== 0) {
        this.vz = 0;
        break;
      }
    }
    const dy = (this.vy * dt) / steps;
    this.onGround = false;
    for (let i = 0; i < steps; i++) {
      if (dy === 0) break;
      if (!this.collides(this.x, this.y + dy, this.z)) this.y += dy;
      else {
        // A block in the way of gravity is ground, above or below.
        const probe = 0.03 * dir;
        if (this.collides(this.x, this.y + probe, this.z)) this.onGround = true;
        this.vy = 0;
        break;
      }
    }
    if (!this.onGround) {
      // Standing still on a ledge: probe a hair toward gravity.
      const probe = 0.04 * dir;
      if (this.collides(this.x, this.y + probe, this.z)) {
        this.onGround = true;
        if (Math.abs(this.vy) < 1) this.vy = 0;
      }
    }
    if (this.onGround && (Math.abs(this.vx) > 0.2 || Math.abs(this.vz) > 0.2)) {
      this.walkTime += dt * 9;
    }
  }

  /** The camera sits at the eyes, rolled with the "up" the tide has given the world. */
  applyCamera(camera, roll, shakeX = 0, shakeY = 0) {
    camera.position.set(this.x + shakeX, this.y + PLAYER.eye + shakeY, this.z);
    camera.rotation.set(this.pitch, this.yaw, roll, 'YXZ');
  }

  /** Looking direction (unit vector), used for mining and for the sky's sun rays. */
  forward() {
    const cp = Math.cos(this.pitch);
    return {
      x: -Math.sin(this.yaw) * cp,
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * cp,
    };
  }
}
