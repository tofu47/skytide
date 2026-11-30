// Little chips of the world: they fly when a block breaks, puff when one is placed, and settle
// down in whichever direction the tide is pulling. One Points cloud with a soft painted dot.
import { KINDS } from './rules.js';
import { createSparkTexture } from './palette.js';

export class Sparks {
  constructor(scene, capacity = 280) {
    this.capacity = capacity;
    this.bits = [];
    this.xyz = new Float32Array(capacity * 3);
    this.rgb = new Float32Array(capacity * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.xyz, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.rgb, 3));
    geometry.setDrawRange(0, 0);
    this.cloud = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.24,
        sizeAttenuation: true,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        map: createSparkTexture(),
        blending: THREE.NormalBlending,
      }),
    );
    this.cloud.frustumCulled = false;
    this.cloud.renderOrder = 3;
    scene.add(this.cloud);
  }

  burst(cellX, cellY, cellZ, kind, count = 14, gravityDir = -1, speed = 3) {
    const hue = new THREE.Color(KINDS[kind]?.hue ?? '#cccccc');
    for (let i = 0; i < count; i++) {
      if (this.bits.length >= this.capacity) this.bits.shift();
      const angle = Math.random() * Math.PI * 2;
      const lift = Math.random() * 2 - 0.5;
      const reach = 0.6 + Math.random() * 0.6;
      this.bits.push({
        x: cellX + 0.5 + Math.cos(angle) * 0.36,
        y: cellY + 0.5 + (Math.random() - 0.5) * 0.7,
        z: cellZ + 0.5 + Math.sin(angle) * 0.36,
        vx: Math.cos(angle) * speed * reach,
        vy: (lift - 0.2) * speed * 0.8 + gravityDir * 0.5,
        vz: Math.sin(angle) * speed * reach,
        life: 0.45 + Math.random() * 0.4,
        max: 0.85,
        r: hue.r,
        g: hue.g,
        b: hue.b,
      });
    }
  }

  update(dt, gravityDir) {
    let drawn = 0;
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const bit = this.bits[i];
      bit.life -= dt;
      if (bit.life <= 0) {
        this.bits.splice(i, 1);
        continue;
      }
      bit.vy += gravityDir * 12 * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.z += bit.vz * dt;
      bit.vx *= 0.96;
      bit.vz *= 0.96;
      const fade = Math.max(0, bit.life / bit.max);
      const at = drawn * 3;
      this.xyz[at] = bit.x;
      this.xyz[at + 1] = bit.y;
      this.xyz[at + 2] = bit.z;
      const light = 0.55 + fade * 0.65;
      this.rgb[at] = bit.r * light;
      this.rgb[at + 1] = bit.g * light;
      this.rgb[at + 2] = bit.b * light;
      drawn++;
    }
    this.cloud.geometry.setDrawRange(0, drawn);
    this.cloud.geometry.attributes.position.needsUpdate = true;
    this.cloud.geometry.attributes.color.needsUpdate = true;
  }

  clear() {
    this.bits.length = 0;
    this.cloud.geometry.setDrawRange(0, 0);
  }
}
