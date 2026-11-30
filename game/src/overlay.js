// The heads-up display and every screen around the game: hearts, crystal goal, score, altitude,
// the sun/moon tide dial with its countdown, the DUSKFALL warning, the hotbar with icons cut from
// the block atlas, toasts, title, pause, game over and the SKYMASTER win panel. The 3D game only
// calls update() and a few setters; all of this layer's art is CSS or the canvas dial below.
import { BELT, KINDS, TILE, ATLAS, GOAL, TIDE, TURF, SOIL, ROCK, TIMBER, FOLIAGE, SHARD } from './rules.js';

const find = (id) => document.getElementById(id);

const ICON_TILE = {
  [TURF]: TILE.turfSide,
  [SOIL]: TILE.soil,
  [ROCK]: TILE.rock,
  [TIMBER]: TILE.bark,
  [FOLIAGE]: TILE.foliage,
  [SHARD]: TILE.shard,
};

function clockText(seconds) {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export class Overlay {
  constructor(atlas) {
    this.atlas = atlas;
    this.root = find('hud');
    this.screens = {
      title: find('titleScreen'),
      pause: find('pauseScreen'),
      over: find('overScreen'),
      win: find('winScreen'),
    };
    this.dial = find('tideDial');
    this.dialPen = this.dial.getContext('2d');
    this.heartRow = find('heartRow');
    this.crystalCount = find('crystalCount');
    this.scoreCount = find('scoreCount');
    this.altitude = find('altitude');
    this.pilotTag = find('pilotTag');
    this.caption = find('tideCaption');
    this.clock = find('tideClock');
    this.phase = find('tideState');
    this.duskBanner = find('duskBanner');
    this.duskNote = find('duskNote');
    this.noticeBox = find('notice');
    this.hint = find('hint');
    this.soundButton = find('soundToggle');
    this.nameInput = find('pilotName');
    this.belt = find('belt');
    this.slots = [];
    this.shownHearts = -1;
    this.noticeLeft = 0;
    this.hintLeft = 0;

    this.buildBelt();
    this.loadPreferences();
  }

  get pilotName() {
    const typed = (this.nameInput?.value ?? '').trim().slice(0, 16);
    return typed.length > 0 ? typed : 'Skyfarer';
  }

  loadPreferences() {
    try {
      const name = window.localStorage.getItem('skytide-pilot');
      if (name) this.nameInput.value = name;
    } catch {
      // A private window simply starts with the default name.
    }
    try {
      const best = Number.parseInt(window.localStorage.getItem('skytide-best') ?? '0', 10) || 0;
      find('bestScore').textContent = best > 0 ? `BEST ${best.toLocaleString('en-US')}` : 'NO RUNS YET';
    } catch {
      find('bestScore').textContent = 'NO RUNS YET';
    }
  }

  rememberPilot() {
    try {
      window.localStorage.setItem('skytide-pilot', this.pilotName);
    } catch {
      // Name memory is a nicety, not a requirement.
    }
  }

  saveBest(score) {
    try {
      const best = Number.parseInt(window.localStorage.getItem('skytide-best') ?? '0', 10) || 0;
      const shown = Math.max(best, Math.floor(score));
      window.localStorage.setItem('skytide-best', String(shown));
      find('bestScore').textContent = shown > 0 ? `BEST ${shown.toLocaleString('en-US')}` : 'NO RUNS YET';
    } catch {
      // No storage: the best score lasts the visit.
    }
  }

  buildBelt() {
    this.belt.innerHTML = '';
    BELT.forEach((kind, index) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const icon = document.createElement('canvas');
      icon.width = 48;
      icon.height = 48;
      const pen = icon.getContext('2d');
      pen.imageSmoothingEnabled = false;
      const tile = ICON_TILE[kind];
      const sx = (tile % ATLAS.across) * ATLAS.size;
      const sy = Math.floor(tile / ATLAS.across) * ATLAS.size;
      pen.drawImage(this.atlas.image, sx, sy, ATLAS.size, ATLAS.size, 0, 0, 48, 48);
      const key = document.createElement('span');
      key.className = 'slotKey';
      key.textContent = String(index + 1);
      const count = document.createElement('span');
      count.className = 'slotCount';
      count.textContent = '0';
      slot.append(icon, key, count);
      slot.title = KINDS[kind].title;
      this.belt.append(slot);
      this.slots.push({ box: slot, count });
    });
  }

  setMuted(muted) {
    this.soundButton.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
    this.soundButton.classList.toggle('off', muted);
  }

  /** Show one named screen, or null for the in-game HUD. */
  showScreen(name) {
    for (const [key, el] of Object.entries(this.screens)) el.classList.toggle('hidden', key !== name);
    this.root.classList.toggle('hidden', name !== null);
    if (name !== null) this.duskBanner.classList.add('hidden');
    this.screens.title.classList.toggle('titleLive', name === 'title');
  }

  stageTitle() {
    this.showScreen('title');
    find('overScore').textContent = '0';
  }

  notice(text, tone = 'info', seconds = 2.6) {
    this.noticeBox.textContent = text;
    this.noticeBox.className = `show ${tone}`;
    this.noticeLeft = seconds;
  }

  beginHint() {
    this.hint.classList.remove('faded');
    this.hintLeft = 13;
  }

  hideHint() {
    this.hint.classList.add('faded');
    this.hintLeft = 0;
  }

  flashHurt() {
    const wash = find('hurtFlash');
    wash.classList.remove('hit');
    void wash.offsetWidth;
    wash.classList.add('hit');
  }

  update(game, dt) {
    const state = game.state;
    if (game.mode === 'play' || game.mode === 'paused') {
      if (this.shownHearts !== state.hearts || this.heartRow.childElementCount === 0) {
        this.shownHearts = state.hearts;
        this.heartRow.innerHTML = '';
        for (let i = 0; i < GOAL.hearts; i++) {
          const heart = document.createElement('span');
          heart.className = i < state.hearts ? 'heart' : 'heart gone';
          heart.textContent = '♥';
          this.heartRow.append(heart);
        }
      }
      this.crystalCount.textContent = `${state.shards} / ${GOAL.shardsToWin}`;
      this.scoreCount.textContent = Math.floor(state.score).toLocaleString('en-US');
      this.altitude.textContent = `${Math.max(0, Math.round(state.altitude))} m`;
      this.pilotTag.textContent = state.pilotName;
      this.slots.forEach((slot, index) => {
        const kind = BELT[index];
        slot.box.classList.toggle('active', index === state.selected);
        slot.count.textContent = String(state.bag[kind] ?? 0);
        slot.box.classList.toggle('empty', (state.bag[kind] ?? 0) === 0);
      });

      const night = state.night;
      const left = night ? TIDE.span - state.phase : TIDE.daylight - state.phase;
      const warning = !night && left <= TIDE.alert;
      this.caption.textContent = night ? 'SUNRISE IN' : 'FLIP IN';
      this.clock.textContent = clockText(left);
      this.clock.classList.toggle('soon', warning);
      this.clock.classList.toggle('night', night);
      this.phase.textContent = night ? 'NIGHTTIDE · GRAVITY UP' : warning ? 'DUSKFALL' : 'DAYTIDE';
      this.duskBanner.classList.toggle('hidden', !warning);
      if (warning) this.duskNote.textContent = `GRAVITY FLIPS IN ${Math.ceil(left)}s — BUILD HIGH`;
      this.root.classList.toggle('night', night);
      this.drawDial(state.phase, night, warning);
    }

    if (this.noticeLeft > 0) {
      this.noticeLeft -= dt;
      if (this.noticeLeft <= 0) this.noticeBox.className = '';
    }
    if (this.hintLeft > 0) {
      this.hintLeft -= dt;
      if (this.hintLeft <= 0) this.hint.classList.add('faded');
    }
  }

  /** A full ring is one tide; the marker is the sun by day and the bitten moon by night. */
  drawDial(phase, night, warning) {
    const pen = this.dialPen;
    const size = this.dial.width;
    const mid = size / 2;
    const radius = mid - 7;
    const progress = phase / TIDE.span;
    pen.clearRect(0, 0, size, size);

    pen.beginPath();
    pen.arc(mid, mid, radius + 3, 0, Math.PI * 2);
    pen.fillStyle = 'rgba(10,14,28,0.55)';
    pen.fill();

    pen.lineWidth = 5;
    pen.strokeStyle = 'rgba(255,255,255,0.13)';
    pen.beginPath();
    pen.arc(mid, mid, radius, 0, Math.PI * 2);
    pen.stroke();

    const flipAngle = (TIDE.daylight / TIDE.span) * Math.PI * 2 - Math.PI / 2;
    pen.strokeStyle = warning ? '#ff9d62' : '#ffd36b';
    pen.beginPath();
    pen.arc(mid, mid, radius, -Math.PI / 2, flipAngle);
    pen.stroke();
    pen.strokeStyle = '#7c68ff';
    pen.beginPath();
    pen.arc(mid, mid, radius, flipAngle, Math.PI * 1.5);
    pen.stroke();

    for (let tick = 0; tick < 6; tick++) {
      const angle = -Math.PI / 2 + (tick / 6) * Math.PI * 2;
      pen.strokeStyle = 'rgba(255,255,255,0.22)';
      pen.lineWidth = 1;
      pen.beginPath();
      pen.moveTo(mid + Math.cos(angle) * (radius - 6), mid + Math.sin(angle) * (radius - 6));
      pen.lineTo(mid + Math.cos(angle) * (radius + 1), mid + Math.sin(angle) * (radius + 1));
      pen.stroke();
    }

    const angle = -Math.PI / 2 + progress * Math.PI * 2;
    const markerX = mid + Math.cos(angle) * radius;
    const markerY = mid + Math.sin(angle) * radius;
    pen.beginPath();
    pen.arc(markerX, markerY, 7.5, 0, Math.PI * 2);
    pen.fillStyle = night ? '#c4e3ff' : warning ? '#ff8b5a' : '#fff0b3';
    pen.shadowColor = pen.fillStyle;
    pen.shadowBlur = 12;
    pen.fill();
    pen.shadowBlur = 0;
    if (night) {
      pen.beginPath();
      pen.arc(markerX + 2.6, markerY - 1.8, 6.2, 0, Math.PI * 2);
      pen.fillStyle = 'rgba(16,14,40,0.86)';
      pen.fill();
    }

    pen.fillStyle = warning ? '#ffb070' : 'rgba(255,255,255,0.8)';
    pen.beginPath();
    pen.moveTo(mid, 2);
    pen.lineTo(mid - 5, 9);
    pen.lineTo(mid + 5, 9);
    pen.closePath();
    pen.fill();
  }

  showWin(state) {
    this.saveBest(state.score);
    find('winScore').textContent = Math.floor(state.score).toLocaleString('en-US');
    find('winCrystals').textContent = String(state.shards);
    find('winHeight').textContent = `${Math.max(0, Math.round(state.highestPlaced))} m`;
    this.showScreen('win');
  }

  showOver(state) {
    this.saveBest(state.score);
    find('overScore').textContent = Math.floor(state.score).toLocaleString('en-US');
    find('overCrystals').textContent = `${state.shards} / ${GOAL.shardsToWin}`;
    find('overHeight').textContent = `${Math.max(0, Math.round(state.highestPlaced))} m`;
    find('overName').textContent = state.pilotName;
    this.showScreen('over');
  }
}
