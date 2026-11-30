// The DOM heads-up display and the menu screens: hearts, crystal goal, score, altitude, the
// sun/moon dial with its flip countdown, the DUSKFALL banner, the hotbar (icons cut from the block
// atlas), toasts, title, pause, game over and the SKYMASTER win screen. The 3D game only calls
// update() and a few setters; every pixel of HUD art is CSS or this canvas dial.
import { BLOCKS, HOTBAR, SCORE, TIDE, TILE, ATLAS } from './config.js';

const $ = (id) => document.getElementById(id);

const TILE_FOR_ICON = {
  [BLOCKS[1].id]: TILE.grassSide,
  [BLOCKS[2].id]: TILE.dirt,
  [BLOCKS[3].id]: TILE.stone,
  [BLOCKS[4].id]: TILE.woodSide,
  [BLOCKS[5].id]: TILE.leaf,
  [BLOCKS[6].id]: TILE.crystal,
};

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class Hud {
  constructor(atlas) {
    this.atlas = atlas;
    this.root = $('hud');
    this.title = $('title');
    this.pause = $('pause');
    this.over = $('over');
    this.winScreen = $('win');
    this.dial = $('dial');
    this.dialCtx = this.dial.getContext('2d');
    this.hearts = $('hearts');
    this.crystalText = $('crystals');
    this.scoreText = $('score');
    this.heightText = $('height');
    this.timerText = $('timer');
    this.timerLabel = $('timer-label');
    this.phaseText = $('phase');
    this.warning = $('warning');
    this.warningSub = $('warning-sub');
    this.toastBox = $('toast');
    this.crosshair = $('crosshair');
    this.nameTag = $('name-tag');
    this.hint = $('hint');
    this.muteButton = $('mute');
    this.slots = [];

    this.buildHotbar();
    this.toastTimer = 0;
    this.hintTimer = 0;
    this.lastPhase = -1;
    this.drawnHearts = -1;

    // Best score on the title screen, and the name the player enters.
    this.nameInput = $('player-name');
    try {
      const savedName = window.localStorage.getItem('skytide-name');
      if (savedName) this.nameInput.value = savedName;
      const best = Number.parseInt(window.localStorage.getItem('skytide-best') ?? '0', 10) || 0;
      $('best').textContent = best > 0 ? `BEST ${best.toLocaleString('en-US')}` : 'NO RUNS YET';
    } catch {
      $('best').textContent = 'NO RUNS YET';
    }
  }

  get playerName() {
    const name = (this.nameInput?.value ?? '').trim().slice(0, 16);
    return name.length > 0 ? name : 'Skyfarer';
  }

  rememberName() {
    try {
      window.localStorage.setItem('skytide-name', this.playerName);
    } catch {
      // A locked-down browser simply does not remember the name.
    }
  }

  saveBest(score) {
    try {
      const best = Number.parseInt(window.localStorage.getItem('skytide-best') ?? '0', 10) || 0;
      if (score > best) window.localStorage.setItem('skytide-best', String(score));
      const shown = Math.max(best, score);
      $('best').textContent = shown > 0 ? `BEST ${shown.toLocaleString('en-US')}` : 'NO RUNS YET';
    } catch {
      // No storage: the best simply lasts the visit.
    }
  }

  buildHotbar() {
    const bar = $('hotbar');
    bar.innerHTML = '';
    HOTBAR.forEach((id, i) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const icon = document.createElement('canvas');
      icon.width = 48;
      icon.height = 48;
      const ctx = icon.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const tile = TILE_FOR_ICON[id];
      const sx = (tile % ATLAS.cols) * ATLAS.px;
      const sy = Math.floor(tile / ATLAS.cols) * ATLAS.px;
      ctx.drawImage(this.atlas.image, sx, sy, ATLAS.px, ATLAS.px, 0, 0, 48, 48);
      const key = document.createElement('span');
      key.className = 'key';
      key.textContent = String(i + 1);
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = '0';
      slot.append(icon, key, count);
      slot.title = BLOCKS[id].name;
      bar.append(slot);
      this.slots.push({ el: slot, count });
    });
    this.bar = bar;
  }

  damageFlash() {
    const el = $('damage');
    el.classList.remove('hit');
    void el.offsetWidth;
    el.classList.add('hit');
  }

  setMuted(muted) {
    this.muteButton.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
    this.muteButton.classList.toggle('off', muted);
  }

  showScreen(name) {
    for (const [key, el] of Object.entries({ title: this.title, pause: this.pause, over: this.over, win: this.winScreen })) {
      el.classList.toggle('hidden', key !== name);
    }
    const inGame = name === null;
    this.root.classList.toggle('hidden', !inGame);
    if (!inGame) this.warning.classList.add('hidden');
    this.title.classList.toggle('title-live', name === 'title');
  }

  stageTitle() {
    this.showScreen('title');
    $('over-score').textContent = '0';
  }

  toast(text, kind = 'info', seconds = 2.6) {
    this.toastBox.textContent = text;
    this.toastBox.className = `show ${kind}`;
    this.toastTimer = seconds;
  }

  update(game, dt) {
    const state = game.state;
    if (game.mode === 'play' || game.mode === 'paused') {
      if (this.drawnHearts !== state.hearts || this.hearts.childElementCount === 0) {
        this.drawnHearts = state.hearts;
        this.hearts.innerHTML = '';
        for (let i = 0; i < SCORE.hearts; i++) {
          const heart = document.createElement('span');
          heart.className = i < state.hearts ? 'heart' : 'heart lost';
          heart.textContent = '♥';
          this.hearts.append(heart);
        }
      }
      this.crystalText.textContent = `${state.crystals} / ${SCORE.winCrystals}`;
      this.scoreText.textContent = Math.floor(state.score).toLocaleString('en-US');
      this.heightText.textContent = `${Math.max(0, Math.round(state.height))} m`;
      this.nameTag.textContent = state.playerName;
      this.slots.forEach((slot, i) => {
        const id = HOTBAR[i];
        slot.el.classList.toggle('active', i === state.selected);
        slot.count.textContent = String(state.inventory[id] ?? 0);
        slot.el.classList.toggle('empty', (state.inventory[id] ?? 0) === 0);
      });

      const isNight = state.phase >= TIDE.day;
      const remaining = isNight ? TIDE.cycle - state.phase : TIDE.day - state.phase;
      this.timerLabel.textContent = isNight ? 'SUNRISE IN' : 'FLIP IN';
      this.timerText.textContent = formatTime(remaining);
      this.timerText.classList.toggle('soon', !isNight && remaining <= TIDE.warn);
      this.timerText.classList.toggle('night', isNight);
      this.phaseText.textContent = isNight ? 'NIGHTTIDE · GRAVITY UP' : remaining <= TIDE.warn ? 'DUSKFALL' : 'DAYTIDE';

      const warn = !isNight && remaining <= TIDE.warn;
      this.warning.classList.toggle('hidden', !warn);
      if (warn) this.warningSub.textContent = `GRAVITY FLIPS IN ${Math.ceil(remaining)}s — BUILD HIGH`;
      this.root.classList.toggle('night', isNight);
      this.drawDial(state.phase, isNight, warn);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastBox.className = '';
    }
    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) this.hint.classList.add('faded');
    }
  }

  startHints() {
    this.hint.classList.remove('faded');
    this.hintTimer = 14;
  }

  /** The dial: a full ring for the three minute tide, arc by phase, a marker sun or moon. */
  drawDial(phase, isNight, warn) {
    const ctx = this.dialCtx;
    const size = this.dial.width;
    const c = size / 2;
    const r = c - 7;
    const p = phase / TIDE.cycle;
    ctx.clearRect(0, 0, size, size);

    ctx.beginPath();
    ctx.arc(c, c, r + 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,14,28,0.55)';
    ctx.fill();

    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();

    // The day arc runs from the top clockwise to the flip; the night arc closes the ring.
    const dayEnd = (TIDE.day / TIDE.cycle) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = warn ? '#ff9d62' : '#ffd36b';
    ctx.beginPath();
    ctx.arc(c, c, r, -Math.PI / 2, dayEnd);
    ctx.stroke();
    ctx.strokeStyle = '#7c68ff';
    ctx.beginPath();
    ctx.arc(c, c, r, dayEnd, Math.PI * 1.5);
    ctx.stroke();

    // Ticks each 30 seconds.
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i / 6) * Math.PI * 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * (r - 6), c + Math.sin(a) * (r - 6));
      ctx.lineTo(c + Math.cos(a) * (r + 1), c + Math.sin(a) * (r + 1));
      ctx.stroke();
    }

    const angle = -Math.PI / 2 + p * Math.PI * 2;
    const mx = c + Math.cos(angle) * r;
    const my = c + Math.sin(angle) * r;
    ctx.beginPath();
    ctx.arc(mx, my, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = isNight ? '#c4e3ff' : warn ? '#ff8b5a' : '#fff0b3';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    if (isNight) {
      ctx.beginPath();
      ctx.arc(mx + 2.6, my - 1.8, 6.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16,14,40,0.85)';
      ctx.fill();
    }

    // A small arrow at the top marks the flip.
    ctx.fillStyle = warn ? '#ffb070' : 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.moveTo(c, 2);
    ctx.lineTo(c - 5, 9);
    ctx.lineTo(c + 5, 9);
    ctx.closePath();
    ctx.fill();
  }

  showWin(state) {
    this.saveBest(state.score);
    $('win-score').textContent = Math.floor(state.score).toLocaleString('en-US');
    $('win-crystals').textContent = String(state.crystals);
    $('win-height').textContent = `${Math.max(0, Math.round(state.highestPlaced))} m`;
    this.showScreen('win');
  }

  showOver(state) {
    this.saveBest(state.score);
    $('over-score').textContent = Math.floor(state.score).toLocaleString('en-US');
    $('over-crystals').textContent = `${state.crystals} / ${SCORE.winCrystals}`;
    $('over-height').textContent = `${Math.max(0, Math.round(state.highestPlaced))} m`;
    $('over-name').textContent = state.playerName;
    this.showScreen('over');
  }
}
