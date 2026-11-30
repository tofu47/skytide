// The sky, the sea, the clouds and the two lights. The shader dome paints a gradient, a sun disc,
// a moon, stars and a horizon glow; as the tide turns the palette slides from noon through
// DUSKFALL into an inverted violet night, and the fog and lights follow it.
import { COLORS, TIDE, WORLD } from './config.js';

const DAY = {
  top: new THREE.Color(COLORS.dayTop),
  horizon: new THREE.Color(COLORS.dayBottom),
  bottom: new THREE.Color('#8fb9c8'),
  fog: new THREE.Color(COLORS.fogDay),
  sea: new THREE.Color(COLORS.sea),
  hemiSky: new THREE.Color('#bcd9ef'),
  hemiGround: new THREE.Color('#5d6b48'),
  sun: new THREE.Color(COLORS.sun),
};
const DUSK = {
  top: new THREE.Color(COLORS.duskTop),
  horizon: new THREE.Color(COLORS.duskBottom),
  bottom: new THREE.Color('#3e2b55'),
  fog: new THREE.Color('#c07b6b'),
  sea: new THREE.Color('#2b4a68'),
  hemiSky: new THREE.Color('#d79a83'),
  hemiGround: new THREE.Color('#4b3b4b'),
  sun: new THREE.Color('#ffb066'),
};
const NIGHT = {
  top: new THREE.Color('#150f33'),
  horizon: new THREE.Color('#6b4580'),
  bottom: new THREE.Color('#1a1030'),
  fog: new THREE.Color('#4a3364'),
  sea: new THREE.Color('#173a58'),
  hemiSky: new THREE.Color('#8f7cc0'),
  hemiGround: new THREE.Color('#3a2c4a'),
  moon: new THREE.Color(COLORS.moon),
};

function waterTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1d7490';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const wave = Math.sin(x * 0.42 + Math.sin(y * 0.23) * 2.1) + Math.sin(y * 0.31 + x * 0.11);
      if (wave > 1.45) {
        ctx.fillStyle = 'rgba(148,226,235,0.55)';
        ctx.fillRect(x, y, 1, 1);
      } else if (wave > 1.05) {
        ctx.fillStyle = 'rgba(66,174,196,0.5)';
        ctx.fillRect(x, y, 1, 1);
      } else if (wave < -1.5) {
        ctx.fillStyle = 'rgba(9,52,74,0.6)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(26, 26);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

const VERT = `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = `
  varying vec3 vDir;
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunColor;
  uniform vec3 uMoonColor;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform float uSunI;
  uniform float uMoonI;
  uniform float uStars;
  uniform float uTime;
  uniform float uFlash;
  uniform float uNight;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = h >= 0.0
      ? mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.62))
      : mix(uHorizon, uBottom, clamp(-h * 4.0, 0.0, 1.0));

    // A warm band around the horizon at dusk, and a faint band all day.
    float band = exp(-abs(h) * 9.0);
    col += uSunColor * band * (0.06 + 0.14 * (1.0 - uSunI));

    float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
    float sunDisc = smoothstep(0.99905, 0.99950, sunDot);
    col += uSunColor * sunDisc * 1.7 * uSunI;
    col += uSunColor * pow(sunDot, 180.0) * 0.55 * uSunI;
    col += uSunColor * pow(sunDot, 7.0) * 0.12 * uSunI;

    float moonDot = max(dot(d, normalize(uMoonDir)), 0.0);
    float moonDisc = smoothstep(0.99930, 0.99962, moonDot);
    col += uMoonColor * moonDisc * 1.05 * uMoonI;
    col += uMoonColor * pow(moonDot, 260.0) * 0.5 * uMoonI;
    // The moon's own shadow, a dark bite out of the disc.
    float biteDot = max(dot(d, normalize(uMoonDir + vec3(0.012, 0.010, 0.0))), 0.0);
    float bite = smoothstep(0.99945, 0.99972, biteDot);
    col -= uMoonColor * bite * 0.55 * uMoonI;

    // Stars: a sparse hash of the view direction, only when the tide is dark.
    vec2 sky = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * vec2(41.0, 34.0);
    vec2 cell = floor(sky * 5.0);
    float rnd = hash(cell);
    float star = step(0.9965, rnd) * smoothstep(0.0, 0.08, h + 0.1);
    float twinkle = 0.55 + 0.45 * sin(uTime * 2.2 + rnd * 60.0);
    col += vec3(0.75, 0.86, 1.0) * star * twinkle * uStars * 1.1;
    // A faint tilted ribbon of older light across the night sky.
    float ribbon = exp(-pow((h - 0.28 - 0.12 * d.x) * 9.0, 2.0)) * uNight;
    col += vec3(0.16, 0.24, 0.34) * ribbon * 0.45;

    col += vec3(0.55, 0.82, 1.0) * uFlash;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = {
      uTop: { value: DAY.top.clone() },
      uHorizon: { value: DAY.horizon.clone() },
      uBottom: { value: DAY.bottom.clone() },
      uSunColor: { value: DAY.sun.clone() },
      uMoonColor: { value: NIGHT.moon.clone() },
      uSunDir: { value: new THREE.Vector3(0.3, 0.9, 0.2) },
      uMoonDir: { value: new THREE.Vector3(-0.3, -0.9, 0.2) },
      uSunI: { value: 1 },
      uMoonI: { value: 0 },
      uStars: { value: 0 },
      uNight: { value: 0 },
      uTime: { value: 0 },
      uFlash: { value: 0 },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(480, 40, 22),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: VERT,
        fragmentShader: FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1;
    scene.add(this.dome);

    this.hemi = new THREE.HemisphereLight(DAY.hemiSky, DAY.hemiGround, 0.85);
    scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.22);
    scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(DAY.sun, 1.1);
    this.sun.position.set(50, 90, 30);
    scene.add(this.sun);
    this.moon = new THREE.DirectionalLight(NIGHT.moon, 0);
    this.moon.position.set(-50, -80, 20);
    scene.add(this.moon);

    this.waterTexture = waterTexture();
    this.sea = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 900),
      new THREE.MeshLambertMaterial({
        map: this.waterTexture,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        color: DAY.sea,
      }),
    );
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.set(WORLD.sx / 2, WORLD.sea + 0.42, WORLD.sz / 2);
    this.sea.renderOrder = 1;
    scene.add(this.sea);
    this.deep = new THREE.Mesh(
      new THREE.PlaneGeometry(1000, 1000),
      new THREE.MeshBasicMaterial({ color: COLORS.deep }),
    );
    this.deep.rotation.x = -Math.PI / 2;
    this.deep.position.set(WORLD.sx / 2, -8, WORLD.sz / 2);
    scene.add(this.deep);

    this.fog = new THREE.Fog(COLORS.fogDay, 50, 210);
    scene.fog = this.fog;
    this.tmp = new THREE.Color();
    this.tmp2 = new THREE.Color();
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.moonDir = new THREE.Vector3(0, -1, 0);
  }

  /** Blend two palettes; `t` 0 keeps a, 1 takes b. */
  mixColor(target, a, b, t) {
    target.copy(a).lerp(b, t);
    return target;
  }

  /**
   * Advance the sky's own clock. `phase` is seconds into the 3 minute tide, `flash` a 0..1
   * white-blue bloom used at the instant of the flip.
   */
  update(phase, flash = 0, realTime = 0, camera = null) {
    const u = this.uniforms;
    const dayP = Math.min(1, Math.max(0, phase / TIDE.day));
    const night = phase >= TIDE.day ? Math.min(1, (phase - TIDE.day) / 10) : 0;
    const warnStart = TIDE.day - TIDE.warn;
    // Dusk climbs through the warning and stays at full warmth into the flip, then night takes over.
    const dusk = phase > warnStart ? Math.min(1, (phase - warnStart) / TIDE.warn) : 0;

    // Sun and moon ride the same east-west arc, one above and one below.
    const a = 0.22 + dayP * (Math.PI - 0.34);
    this.sunDir.set(Math.cos(a), Math.sin(a), 0.34).normalize();
    const nightP = phase >= TIDE.day ? Math.min(1, (phase - TIDE.day) / TIDE.night) : 0;
    const a2 = 0.25 + nightP * (Math.PI - 0.5);
    this.moonDir.set(Math.cos(a2), Math.sin(a2) * 0.9, -0.3).normalize();

    // Palette: day to dusk over the warning, dusk to night as the flip lands.
    const top = this.mixColor(u.uTop.value, DAY.top, DUSK.top, dusk).lerp(NIGHT.top, night);
    const horizon = this.mixColor(u.uHorizon.value, DAY.horizon, DUSK.horizon, dusk).lerp(NIGHT.horizon, night);
    this.mixColor(u.uBottom.value, DAY.bottom, DUSK.bottom, dusk).lerp(NIGHT.bottom, night);
    const sunI = Math.max(0, Math.min(1, this.sunDir.y * 3.4)) * (1 - night);
    u.uSunI.value = sunI;
    u.uMoonI.value = night * 0.9;
    u.uStars.value = Math.max(0, night * 1.1 - 0.1);
    u.uNight.value = night;
    u.uFlash.value = flash;
    u.uTime.value = realTime;
    u.uSunDir.value.copy(this.sunDir);
    u.uMoonDir.value.copy(this.moonDir);
    u.uSunColor.value.copy(DAY.sun).lerp(DUSK.sun, dusk * (1 - night));

    this.hemi.color.copy(DAY.hemiSky).lerp(DUSK.hemiSky, dusk).lerp(NIGHT.hemiSky, night);
    this.hemi.groundColor.copy(DAY.hemiGround).lerp(DUSK.hemiGround, dusk).lerp(NIGHT.hemiGround, night);
    this.hemi.intensity = 0.95 - night * 0.38;
    this.ambient.intensity = 0.24 + night * 0.06;

    const lightDir = night > 0.5 ? this.moonDir : this.sunDir;
    this.sun.position.set(lightDir.x * 90, lightDir.y * 90, lightDir.z * 90);
    this.sun.intensity = (0.25 + sunI * 1.05) * (1 - night);
    this.sun.color.copy(DAY.sun).lerp(DUSK.sun, dusk);
    this.moon.position.set(this.moonDir.x * 90, this.moonDir.y * 90, this.moonDir.z * 90);
    this.moon.intensity = night * 0.62;

    this.fog.color.copy(DAY.fog).lerp(DUSK.fog, dusk).lerp(NIGHT.fog, night);
    this.fog.near = 55 - night * 18;
    this.fog.far = 260 - night * 70;

    this.sea.material.color.copy(DAY.sea).lerp(DUSK.sea, dusk).lerp(NIGHT.sea, night);
    this.waterTexture.offset.x = realTime * 0.006;
    this.waterTexture.offset.y = realTime * 0.004;
    this.sea.position.y = WORLD.sea + 0.42 + Math.sin(realTime * 0.7) * 0.05;

    if (camera) {
      this.dome.position.copy(camera.position);
      // Keep the sea centred under the eye so its edge is always beyond the fog, never a line.
      this.sea.position.x = camera.position.x;
      this.sea.position.z = camera.position.z;
      this.deep.position.x = camera.position.x;
      this.deep.position.z = camera.position.z;
    }
  }
}
