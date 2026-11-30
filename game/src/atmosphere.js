// The sky, the sea and the two lights. A shader dome paints a gradient, a travelling sun and
// moon, stars and a horizon band; as the tide turns, the palette slides from noon through a warm
// DUSKFALL into an inverted violet night. Fog, ambient light and sea colour follow the same clock.
import { HORIZON, TIDE, FIELD } from './rules.js';
import { createSeaTexture } from './palette.js';

const NOON = {
  high: new THREE.Color(HORIZON.dayHigh),
  low: new THREE.Color(HORIZON.dayLow),
  nadir: new THREE.Color('#8fb9c8'),
  fog: new THREE.Color(HORIZON.fogDay),
  water: new THREE.Color(HORIZON.sea),
  skyLight: new THREE.Color('#bcd9ef'),
  groundLight: new THREE.Color('#5d6b48'),
  glow: new THREE.Color(HORIZON.sun),
};
const DUSK = {
  high: new THREE.Color(HORIZON.duskHigh),
  low: new THREE.Color(HORIZON.duskLow),
  nadir: new THREE.Color('#3e2b55'),
  fog: new THREE.Color('#c07b6b'),
  water: new THREE.Color('#2b4a68'),
  skyLight: new THREE.Color('#d79a83'),
  groundLight: new THREE.Color('#4b3b4b'),
  glow: new THREE.Color('#ffb066'),
};
const NIGHT = {
  high: new THREE.Color('#150f33'),
  low: new THREE.Color('#6b4580'),
  nadir: new THREE.Color('#1a1030'),
  fog: new THREE.Color('#4a3364'),
  water: new THREE.Color('#173a58'),
  skyLight: new THREE.Color('#8f7cc0'),
  groundLight: new THREE.Color('#3a2c4a'),
  glow: new THREE.Color(HORIZON.moon),
};

const DOME_VERTEX = `
  varying vec3 vRay;
  void main() {
    vRay = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const DOME_FRAGMENT = `
  varying vec3 vRay;
  uniform vec3 uHigh;
  uniform vec3 uLow;
  uniform vec3 uNadir;
  uniform vec3 uGlow;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform float uSunPower;
  uniform float uMoonPower;
  uniform float uStars;
  uniform float uNight;
  uniform float uTime;
  uniform float uFlash;

  float speckle(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec3 dir = normalize(vRay);
    float lift = dir.y;
    vec3 shade = lift >= 0.0
      ? mix(uLow, uHigh, pow(clamp(lift, 0.0, 1.0), 0.6))
      : mix(uLow, uNadir, clamp(-lift * 4.0, 0.0, 1.0));
    float rim = exp(-abs(lift) * 8.5);
    shade += uGlow * rim * (0.05 + 0.14 * (1.0 - uSunPower));

    float toSun = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunDisc = smoothstep(0.99903, 0.99952, toSun);
    shade += uGlow * sunDisc * 1.8 * uSunPower;
    shade += uGlow * pow(toSun, 170.0) * 0.6 * uSunPower;
    shade += uGlow * pow(toSun, 6.0) * 0.10 * uSunPower;

    float toMoon = max(dot(dir, normalize(uMoonDir)), 0.0);
    float moonDisc = smoothstep(0.99928, 0.99962, toMoon);
    shade += uGlow * moonDisc * 1.05 * uMoonPower;
    shade += uGlow * pow(toMoon, 240.0) * 0.45 * uMoonPower;
    float shadow = smoothstep(0.99946, 0.99974, max(dot(dir, normalize(uMoonDir + vec3(0.014, 0.010, 0.0))), 0.0));
    shade -= uGlow * shadow * 0.5 * uMoonPower;

    vec2 sphere = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0))) * vec2(39.0, 32.0);
    vec2 starCell = floor(sphere * 5.0);
    float grain = speckle(starCell);
    float star = step(0.9962, grain) * smoothstep(0.0, 0.1, lift + 0.08);
    float twinkle = 0.55 + 0.45 * sin(uTime * 2.1 + grain * 55.0);
    shade += vec3(0.76, 0.87, 1.0) * star * twinkle * uStars;

    float ribbon = exp(-pow((lift - 0.3 - 0.11 * dir.x) * 8.0, 2.0)) * uNight;
    shade += vec3(0.15, 0.23, 0.34) * ribbon * 0.4;

    shade += vec3(0.6, 0.85, 1.0) * uFlash;
    gl_FragColor = vec4(shade, 1.0);
  }
`;

export class Atmosphere {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = {
      uHigh: { value: NOON.high.clone() },
      uLow: { value: NOON.low.clone() },
      uNadir: { value: NOON.nadir.clone() },
      uGlow: { value: NOON.glow.clone() },
      uSunDir: { value: new THREE.Vector3(0.3, 0.9, 0.2) },
      uMoonDir: { value: new THREE.Vector3(-0.3, -0.9, 0.2) },
      uSunPower: { value: 1 },
      uMoonPower: { value: 0 },
      uStars: { value: 0 },
      uNight: { value: 0 },
      uTime: { value: 0 },
      uFlash: { value: 0 },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(480, 36, 20),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: DOME_VERTEX,
        fragmentShader: DOME_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1;
    scene.add(this.dome);

    this.skyLight = new THREE.HemisphereLight(NOON.skyLight, NOON.groundLight, 0.9);
    scene.add(this.skyLight);
    this.fill = new THREE.AmbientLight(0xffffff, 0.24);
    scene.add(this.fill);
    // A weak light from below keeps the underside of a sky isle readable, by day and by night.
    this.bounce = new THREE.DirectionalLight(0xa8d8ff, 0.3);
    this.bounce.position.set(0, -60, -10);
    scene.add(this.bounce);
    this.sun = new THREE.DirectionalLight(NOON.glow, 1.1);
    this.sun.position.set(40, 80, 30);
    scene.add(this.sun);
    this.moon = new THREE.DirectionalLight(HORIZON.moon, 0);
    this.moon.position.set(-40, -80, 20);
    scene.add(this.moon);

    this.waterSheet = createSeaTexture();
    this.sea = new THREE.Mesh(
      new THREE.PlaneGeometry(880, 880),
      new THREE.MeshLambertMaterial({
        map: this.waterSheet,
        transparent: true,
        opacity: 0.87,
        depthWrite: false,
        color: NOON.water,
      }),
    );
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.set(FIELD.hub, FIELD.sea + 0.4, FIELD.hub);
    this.sea.renderOrder = 1;
    scene.add(this.sea);

    this.trench = new THREE.Mesh(
      new THREE.PlaneGeometry(980, 980),
      new THREE.MeshBasicMaterial({ color: HORIZON.trench }),
    );
    this.trench.rotation.x = -Math.PI / 2;
    this.trench.position.set(FIELD.hub, -9, FIELD.hub);
    scene.add(this.trench);

    this.fog = new THREE.Fog(HORIZON.fogDay, 55, 260);
    scene.fog = this.fog;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.moonDir = new THREE.Vector3(0, -1, 0);
    this.tmp = new THREE.Color();
  }

  shade(target, a, b, t) {
    return target.copy(a).lerp(b, t);
  }

  /**
   * `phase` is seconds into the three minute tide; `flash` blooms at 1 on the flip; `time` drives
   * twinkling stars and drifting water; `camera` keeps the dome and sea centred on the eye.
   */
  update(phase, flash = 0, time = 0, camera = null) {
    const u = this.uniforms;
    const dayTurn = Math.min(1, Math.max(0, phase / TIDE.daylight));
    const nightTurn = phase >= TIDE.daylight ? Math.min(1, (phase - TIDE.daylight) / 10) : 0;
    const duskStart = TIDE.daylight - TIDE.alert;
    const duskTurn = phase > duskStart ? Math.min(1, (phase - duskStart) / TIDE.alert) : 0;

    const sunAngle = 0.2 + dayTurn * (Math.PI - 0.32);
    this.sunDir.set(Math.cos(sunAngle), Math.sin(sunAngle), 0.34).normalize();
    const nightPart = phase >= TIDE.daylight ? Math.min(1, (phase - TIDE.daylight) / TIDE.nightfall) : 0;
    const moonAngle = 0.24 + nightPart * (Math.PI - 0.48);
    this.moonDir.set(Math.cos(moonAngle), Math.sin(moonAngle) * 0.92, -0.3).normalize();

    this.shade(u.uHigh.value, NOON.high, DUSK.high, duskTurn).lerp(NIGHT.high, nightTurn);
    this.shade(u.uLow.value, NOON.low, DUSK.low, duskTurn).lerp(NIGHT.low, nightTurn);
    this.shade(u.uNadir.value, NOON.nadir, DUSK.nadir, duskTurn).lerp(NIGHT.nadir, nightTurn);
    this.shade(u.uGlow.value, NOON.glow, DUSK.glow, duskTurn).lerp(NIGHT.glow, nightTurn);

    const sunPower = Math.max(0, Math.min(1, this.sunDir.y * 3.3)) * (1 - nightTurn);
    u.uSunPower.value = sunPower;
    u.uMoonPower.value = nightTurn * 0.9;
    u.uStars.value = Math.max(0, nightTurn * 1.15 - 0.12);
    u.uNight.value = nightTurn;
    u.uFlash.value = flash;
    u.uTime.value = time;
    u.uSunDir.value.copy(this.sunDir);
    u.uMoonDir.value.copy(this.moonDir);

    this.skyLight.color.copy(NOON.skyLight).lerp(DUSK.skyLight, duskTurn).lerp(NIGHT.skyLight, nightTurn);
    this.skyLight.groundColor
      .copy(NOON.groundLight)
      .lerp(DUSK.groundLight, duskTurn)
      .lerp(NIGHT.groundLight, nightTurn);
    this.skyLight.intensity = 0.98 - nightTurn * 0.4;
    this.fill.intensity = 0.24 + nightTurn * 0.05;
    this.bounce.intensity = 0.28 * (1 - nightTurn) + 0.16 * nightTurn;

    this.sun.position.set(this.sunDir.x * 90, this.sunDir.y * 90, this.sunDir.z * 90);
    this.sun.color.copy(NOON.glow).lerp(DUSK.glow, duskTurn);
    this.sun.intensity = (0.22 + sunPower * 1.02) * (1 - nightTurn);
    this.moon.position.set(this.moonDir.x * 90, this.moonDir.y * 90, this.moonDir.z * 90);
    this.moon.intensity = nightTurn * 0.6;

    this.fog.color.copy(NOON.fog).lerp(DUSK.fog, duskTurn).lerp(NIGHT.fog, nightTurn);
    this.fog.near = 55 - nightTurn * 18;
    this.fog.far = 260 - nightTurn * 70;

    this.sea.material.color.copy(NOON.water).lerp(DUSK.water, duskTurn).lerp(NIGHT.water, nightTurn);
    this.waterSheet.offset.x = time * 0.006;
    this.waterSheet.offset.y = time * 0.004;
    this.sea.position.y = FIELD.sea + 0.4 + Math.sin(time * 0.7) * 0.05;

    if (camera) {
      this.dome.position.copy(camera.position);
      this.sea.position.x = camera.position.x;
      this.sea.position.z = camera.position.z;
      this.trench.position.x = camera.position.x;
      this.trench.position.z = camera.position.z;
    }
  }
}
