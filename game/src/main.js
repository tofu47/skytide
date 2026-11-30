// Boot: one WebGL canvas, a fixed-step loop, pointer lock, the menu buttons, and the ?shot=
// staging the screenshots use. Everything is a file in game/ — three.js is vendored under
// vendor/ as one minified build, and every texture and sound is generated at runtime.
import { createBlockAtlas } from './textures.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Synth } from './audio.js';

THREE.ColorManagement.enabled = false;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7351;

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(0x0a1020, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 620);

const atlas = createBlockAtlas(seed ^ 0x51f7);
const hud = new Hud(atlas);
const synth = new Synth();
let wasLocked = false;
let shotMode = Boolean(shot);

const game = new Game({
  scene,
  camera,
  atlas,
  synth,
  hud,
  seed,
  onEnd: () => {
    if (document.pointerLockElement) document.exitPointerLock();
  },
});

// A handle for the browser console: inspect the run, or pose the screenshots by hand.
window.__skytide = game;

const input = new Input(canvas, {
  onEscape: () => {
    if (shotMode) return;
    if (game.mode === 'play') {
      if (document.pointerLockElement) document.exitPointerLock();
      game.pause();
    } else if (game.mode === 'paused') {
      resumeGame();
    }
  },
  onLock: (locked) => {
    if (shotMode) return;
    if (locked) {
      wasLocked = true;
      if (game.mode === 'paused') game.resume();
    } else if (wasLocked) {
      wasLocked = false;
      if (game.mode === 'play') game.pause();
    }
  },
  onMute: () => toggleMute(),
});

function toggleMute() {
  synth.setMuted(!synth.muted);
  hud.setMuted(synth.muted);
  try {
    window.localStorage.setItem('skytide-muted', synth.muted ? '1' : '0');
  } catch {
    // The mute still lasts the visit.
  }
}
try {
  if (window.localStorage.getItem('skytide-muted') === '1') {
    synth.setMuted(true);
    hud.setMuted(true);
  }
} catch {
  // No storage: sound on by default.
}

function startGame() {
  if (shotMode) return;
  hud.rememberName();
  synth.ensure();
  synth.click();
  game.startRun();
  input.clear();
  input.requestLock();
  hud.startHints();
}

function resumeGame() {
  game.resume();
  input.clear();
  input.requestLock();
}

function toTitle() {
  if (document.pointerLockElement) document.exitPointerLock();
  input.clear();
  game.toTitle();
}

document.getElementById('play').addEventListener('click', startGame);
document.getElementById('resume').addEventListener('click', resumeGame);
document.getElementById('pause-restart').addEventListener('click', startGame);
document.getElementById('pause-title').addEventListener('click', toTitle);
document.getElementById('over-restart').addEventListener('click', startGame);
document.getElementById('over-title').addEventListener('click', toTitle);
document.getElementById('win-restart').addEventListener('click', startGame);
document.getElementById('win-title').addEventListener('click', toTitle);
document.getElementById('mute').addEventListener('click', (event) => {
  event.stopPropagation();
  toggleMute();
});
canvas.addEventListener('click', () => {
  if (shotMode) return;
  if (game.mode === 'play' && !input.locked) input.requestLock();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.mode === 'play' && !shotMode) {
    if (document.pointerLockElement) document.exitPointerLock();
    game.pause();
  }
});

// ---- screenshot staging: pose a real scene, paint it, and wait for the capture ----
if (shotMode) {
  hud.showScreen(null);
  game.prepareShot(shot);
  if (shot === 'title') hud.stageTitle();
  hud.update(game, 0);
  hud.update(game, 0);
  let painted = 0;
  const paint = () => {
    renderer.render(scene, camera);
    if (++painted >= 3) {
      window.__shotReady = true;
      return;
    }
    requestAnimationFrame(paint);
  };
  requestAnimationFrame(paint);
} else {
  let last = performance.now();
  let accumulator = 0;
  const STEP = 1 / 60;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.12);
    last = now;
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      game.update(STEP, input);
      accumulator -= STEP;
      steps += 1;
    }
    if (accumulator > 0.3) accumulator = 0;
    renderer.render(scene, camera);
    hud.update(game, dt);
  }
  requestAnimationFrame(frame);
}
