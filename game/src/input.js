// Keyboard, mouse and pointer lock. Movement keys are held; mining and placing are level-triggered
// so they can repeat at a steady rate; slots and pause are one-shot events the game drains.
import { HOTBAR } from './config.js';

export class Input {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.keys = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.left = false;
    this.right = false;
    this.mineEdge = false;
    this.placeEdge = false;
    this.slots = [];
    this.jumpQueued = false;
    this.mouseX = 0;
    this.mouseY = 0;

    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.left = false;
      this.right = false;
    });
    document.addEventListener('mousemove', (event) => {
      this.mouseX = event.clientX;
      this.mouseY = event.clientY;
      if (document.pointerLockElement === this.canvas) {
        this.lookX += event.movementX;
        this.lookY += event.movementY;
      }
    });
    document.addEventListener('mousedown', (event) => {
      if (document.pointerLockElement !== this.canvas) return;
      if (event.button === 0) {
        this.left = true;
        this.mineEdge = true;
      }
      if (event.button === 2) {
        this.right = true;
        this.placeEdge = true;
      }
    });
    document.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.left = false;
      if (event.button === 2) this.right = false;
    });
    document.addEventListener('contextmenu', (event) => event.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      this.lookX = 0;
      this.lookY = 0;
      if (!locked) {
        this.left = false;
        this.right = false;
        this.keys.clear();
      }
      this.handlers.onLock?.(locked);
    });
    document.addEventListener('pointerlockerror', () => this.handlers.onLock?.(false));
  }

  requestLock() {
    const promise = this.canvas.requestPointerLock?.({ unadjustedMovement: false });
    if (promise && typeof promise.catch === 'function') promise.catch(() => {});
  }

  get locked() {
    return document.pointerLockElement === this.canvas;
  }

  onKeyDown(event) {
    const code = event.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) event.preventDefault();
    if (this.keys.has(code)) return;
    this.keys.add(code);
    if (code.startsWith('Digit')) {
      const n = Number(code.slice(5)) - 1;
      if (n >= 0 && n < HOTBAR.length) this.slots.push(n);
    }
    if (code === 'Escape') this.handlers.onEscape?.();
    if (code === 'KeyM') this.handlers.onMute?.();
    if (code === 'Space') this.jumpQueued = true;
  }

  /** Drain accumulated look deltas for this frame. */
  takeLook() {
    const look = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return look;
  }

  takeSlot() {
    return this.slots.length > 0 ? this.slots.shift() : -1;
  }

  takeJump() {
    const jump = this.jumpQueued;
    this.jumpQueued = false;
    return jump;
  }

  /** Edge-triggered triggers, drained each frame; held buttons are read separately. */
  takeMineEdge() {
    const mine = this.mineEdge;
    this.mineEdge = false;
    return mine;
  }

  takePlaceEdge() {
    const place = this.placeEdge;
    this.placeEdge = false;
    return place;
  }

  move() {
    const forward = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    return { forward, strafe };
  }

  clear() {
    this.keys.clear();
    this.lookX = 0;
    this.lookY = 0;
    this.left = false;
    this.right = false;
    this.mineEdge = false;
    this.placeEdge = false;
    this.slots.length = 0;
    this.jumpQueued = false;
  }
}
