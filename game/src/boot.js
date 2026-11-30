// Boot: one WebGL canvas, a fixed-step loop, pointer lock, the menu buttons, and the ?shot=
// poses used for the screenshots. The game is plain files under game/; three.js is vendored as
// one minified build and every texture and sound is generated at runtime.
import { createAtlas } from './palette.js';
import { Director } from './director.js';
import { Input } from './input.js';
import { Overlay } from './overlay.js';
import { Synth } from './synth.js';

THREE.ColorManagement.enabled = false;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedInput = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedInput) ? seedInput : 7351;

const canvas = document.getElementById('world');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(0x0a1020, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 620);

const atlas = createAtlas(seed ^ 0x51f7);
const overlay = new Overlay(atlas);
const synth = new Synth();
const shotMode = Boolean(shot);
let wasLocked = false;

const game = new Director({
  scene,
  camera,
  atlas,
  synth,
  overlay,
  seed,
  onEnd: () => {
    if (document.pointerLockElement) document.exitPointerLock();
  },
});
window.__skytide = game;

try {
  if (window.localStorage.getItem('skytide-muted') === '1') {
    synth.setMuted(true);
    overlay.setMuted(true);
  }
} catch {
  // No storage: sound starts on.
}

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
  overlay.setMuted(synth.muted);
  try {
    window.localStorage.setItem('skytide-muted', synth.muted ? '1' : '0');
  } catch {
    // The choice still lasts this visit.
  }
}

function startGame() {
  if (shotMode) return;
  overlay.rememberPilot();
  synth.boot();
  synth.click();
  game.startRun();
  input.clear();
  input.requestLock();
  overlay.beginHint();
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

document.getElementById('startButton').addEventListener('click', startGame);
document.getElementById('resumeButton').addEventListener('click', resumeGame);
document.getElementById('pauseRestart').addEventListener('click', startGame);
document.getElementById('pauseTitle').addEventListener('click', toTitle);
document.getElementById('retryButton').addEventListener('click', startGame);
document.getElementById('overTitle').addEventListener('click', toTitle);
document.getElementById('winRestart').addEventListener('click', startGame);
document.getElementById('winTitle').addEventListener('click', toTitle);
document.getElementById('soundToggle').addEventListener('click', (event) => {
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

if (shotMode) {
  overlay.showScreen(null);
  game.prepareShot(shot);
  overlay.update(game, 0);
  overlay.update(game, 0);
  let painted = 0;
  const paint = () => {
    renderer.render(scene, camera);
    painted += 1;
    if (painted >= 3) {
      window.__shotReady = true;
      return;
    }
    requestAnimationFrame(paint);
  };
  requestAnimationFrame(paint);
} else {
  let previous = performance.now();
  let backlog = 0;
  const STEP = 1 / 60;
  const frame = (now) => {
    requestAnimationFrame(frame);
    const elapsed = Math.min((now - previous) / 1000, 0.12);
    previous = now;
    backlog += elapsed;
    let steps = 0;
    while (backlog >= STEP && steps < 5) {
      game.update(STEP, input);
      backlog -= STEP;
      steps += 1;
    }
    if (backlog > 0.3) backlog = 0;
    renderer.render(scene, camera);
    overlay.update(game, elapsed);
  };
  requestAnimationFrame(frame);
}
