// The player's body: a small upright box that walks, hops and falls whichever way the tide is
// pulling. Collision is resolved one axis at a time against the block grid, so an inverted sky
// can catch the player on the underside of an isle and let them walk there.
import { BODY } from './rules.js';

export class Walker {
  constructor(field) {
    this.field = field;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.standing = false;
    this.strideTime = 0;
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
    this.standing = false;
  }

  /** Mouse look; when the world is upside down the vertical axis is reversed to feel natural. */
  look(dx, dy, inverted) {
    this.yaw -= dx * BODY.aim;
    this.pitch -= dy * BODY.aim * (inverted ? -1 : 1);
    const cap = Math.PI * 0.495;
    this.pitch = Math.max(-cap, Math.min(cap, this.pitch));
    const turn = Math.PI * 2;
    this.yaw = (((this.yaw + Math.PI) % turn) + turn) % turn - Math.PI;
  }

  bounds(x, y, z) {
    return {
      minX: x - BODY.edge,
      maxX: x + BODY.edge,
      minY: y,
      maxY: y + BODY.tall,
      minZ: z - BODY.edge,
      maxZ: z + BODY.edge,
    };
  }

  blocked(x, y, z) {
    const b = this.bounds(x, y, z);
    return this.field.boxTouches(b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ);
  }

  wouldStandIn(cellX, cellY, cellZ) {
    const b = this.bounds(this.x, this.y, this.z);
    return (
      cellX + 1 > b.minX &&
      cellX < b.maxX &&
      cellY + 1 > b.minY &&
      cellY < b.maxY &&
      cellZ + 1 > b.minZ &&
      cellZ < b.maxZ
    );
  }

  /**
   * One step. `move` is the held direction, `jump` a fresh press, and `gravityDir` is +1 while
   * the tide pulls upward, -1 while it pulls down.
   */
  step(dt, move, jump, gravityDir) {
    const sine = Math.sin(this.yaw);
    const cosine = Math.cos(this.yaw);
    let wishX = 0;
    let wishZ = 0;
    if (move.forward !== 0 || move.strafe !== 0) {
      wishX = -sine * move.forward + cosine * move.strafe;
      wishZ = -cosine * move.forward - sine * move.strafe;
      const length = Math.hypot(wishX, wishZ) || 1;
      wishX /= length;
      wishZ /= length;
    }
    const grip = this.standing ? BODY.grip : BODY.grip * 0.35;
    const blend = 1 - Math.exp(-grip * dt);
    this.vx += (wishX * BODY.stride - this.vx) * blend;
    this.vz += (wishZ * BODY.stride - this.vz) * blend;
    if (Math.abs(this.vx) < 0.002) this.vx = 0;
    if (Math.abs(this.vz) < 0.002) this.vz = 0;

    this.vy += gravityDir * BODY.pull * dt;
    this.vy = Math.max(-BODY.maxFall, Math.min(BODY.maxFall, this.vy));
    if (jump && this.standing) {
      this.vy = -gravityDir * BODY.hop;
      this.standing = false;
    }

    const slices = 4;
    const stepX = (this.vx * dt) / slices;
    for (let i = 0; i < slices; i++) {
      if (stepX === 0) break;
      if (!this.blocked(this.x + stepX, this.y, this.z)) this.x += stepX;
      else {
        this.vx = 0;
        break;
      }
    }
    const stepZ = (this.vz * dt) / slices;
    for (let i = 0; i < slices; i++) {
      if (stepZ === 0) break;
      if (!this.blocked(this.x, this.y, this.z + stepZ)) this.z += stepZ;
      else {
        this.vz = 0;
        break;
      }
    }
    const stepY = (this.vy * dt) / slices;
    this.standing = false;
    for (let i = 0; i < slices; i++) {
      if (stepY === 0) break;
      if (!this.blocked(this.x, this.y + stepY, this.z)) this.y += stepY;
      else {
        const probe = 0.035 * gravityDir;
        if (this.blocked(this.x, this.y + probe, this.z)) this.standing = true;
        this.vy = 0;
        break;
      }
    }
    if (!this.standing) {
      const report = 0.045 * gravityDir;
      if (this.blocked(this.x, this.y + report, this.z)) {
        this.standing = true;
        if (Math.abs(this.vy) < 1) this.vy = 0;
      }
    }
    if (this.standing && (Math.abs(this.vx) > 0.25 || Math.abs(this.vz) > 0.25)) {
      this.strideTime += dt * 9;
    }
  }

  placeCamera(camera, roll, shakeX = 0, shakeY = 0) {
    camera.position.set(this.x + shakeX, this.y + BODY.eyes + shakeY, this.z);
    camera.rotation.set(this.pitch, this.yaw, roll, 'YXZ');
  }

  forward() {
    const level = Math.cos(this.pitch);
    return {
      x: -Math.sin(this.yaw) * level,
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * level,
    };
  }
}
