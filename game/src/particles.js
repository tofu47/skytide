// Little cubes of the world: a burst when a block breaks, a puff when one is placed, and a trail
// of dust while the tide is turning. One Points cloud, a soft dot texture painted in code.
import { BLOCKS } from './config.js';

function dotTexture() {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.55, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

export class Particles {
  constructor(scene, max = 260) {
    this.max = max;
    this.items = [];
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    geometry.setDrawRange(0, 0);
    this.material = new THREE.PointsMaterial({
      size: 0.22,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      map: dotTexture(),
      blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
  }

  burst(x, y, z, id, count = 14, upDir = 1, speed = 3) {
    const color = new THREE.Color(BLOCKS[id]?.color ?? '#cccccc');
    for (let i = 0; i < count; i++) {
      if (this.items.length >= this.max) this.items.shift();
      const angle = Math.random() * Math.PI * 2;
      const lift = Math.random() * 2 - 0.5;
      const radius = 0.65 + Math.random() * 0.5;
      this.items.push({
        x: x + 0.5 + Math.cos(angle) * 0.36,
        y: y + 0.5 + (Math.random() - 0.5) * 0.7,
        z: z + 0.5 + Math.sin(angle) * 0.36,
        vx: Math.cos(angle) * speed * radius,
        vy: (lift - 0.2) * speed * 0.8 - upDir * 0.6,
        vz: Math.sin(angle) * speed * radius,
        life: 0.45 + Math.random() * 0.4,
        max: 0.85,
        r: color.r,
        g: color.g,
        b: color.b,
      });
    }
  }

  update(dt, upDir) {
    let count = 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      p.vy -= upDir * 12 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.96;
      p.vz *= 0.96;
      const fade = Math.max(0, p.life / p.max);
      const at = count * 3;
      this.positions[at] = p.x;
      this.positions[at + 1] = p.y;
      this.positions[at + 2] = p.z;
      this.colors[at] = p.r * (0.55 + fade * 0.65);
      this.colors[at + 1] = p.g * (0.55 + fade * 0.65);
      this.colors[at + 2] = p.b * (0.55 + fade * 0.65);
      count++;
    }
    const geometry = this.points.geometry;
    geometry.setDrawRange(0, count);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }

  clear() {
    this.items.length = 0;
    this.points.geometry.setDrawRange(0, 0);
  }
}
