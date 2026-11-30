// Keyboard, mouse and pointer lock. Held keys drive movement; clicks are held so mining and
// placing repeat at a steady rate; number keys and Escape are one-shot events the game drains.
import { BELT } from './rules.js';

export class Input {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.held = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.left = false;
    this.right = false;
    this.mineEdge = false;
    this.placeEdge = false;
    this.slotQueue = [];
    this.jumpQueued = false;

    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('mousemove', (event) => {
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
      if (!locked) this.releaseAll();
      this.handlers.onLock?.(locked);
    });
    document.addEventListener('pointerlockerror', () => this.handlers.onLock?.(false));
  }

  onKeyDown(event) {
    const code = event.code;
    if (code === 'Space' || code.startsWith('Arrow')) event.preventDefault();
    if (this.held.has(code)) return;
    this.held.add(code);
    if (code.startsWith('Digit')) {
      const slot = Number(code.slice(5)) - 1;
      if (slot >= 0 && slot < BELT.length) this.slotQueue.push(slot);
    }
    if (code === 'Escape') this.handlers.onEscape?.();
    if (code === 'KeyM') this.handlers.onMute?.();
    if (code === 'Space') this.jumpQueued = true;
  }

  requestLock() {
    const request = this.canvas.requestPointerLock?.({ unadjustedMovement: false });
    if (request && typeof request.catch === 'function') request.catch(() => {});
  }

  get locked() {
    return document.pointerLockElement === this.canvas;
  }

  takeLook() {
    const look = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return look;
  }

  takeSlot() {
    return this.slotQueue.length > 0 ? this.slotQueue.shift() : -1;
  }

  takeJump() {
    const jump = this.jumpQueued;
    this.jumpQueued = false;
    return jump;
  }

  takeMineEdge() {
    const edge = this.mineEdge;
    this.mineEdge = false;
    return edge;
  }

  takePlaceEdge() {
    const edge = this.placeEdge;
    this.placeEdge = false;
    return edge;
  }

  move() {
    const forward =
      (this.held.has('KeyW') || this.held.has('ArrowUp') ? 1 : 0) -
      (this.held.has('KeyS') || this.held.has('ArrowDown') ? 1 : 0);
    const strafe =
      (this.held.has('KeyD') || this.held.has('ArrowRight') ? 1 : 0) -
      (this.held.has('KeyA') || this.held.has('ArrowLeft') ? 1 : 0);
    return { forward, strafe };
  }

  releaseAll() {
    this.held.clear();
    this.left = false;
    this.right = false;
  }

  clear() {
    this.releaseAll();
    this.lookX = 0;
    this.lookY = 0;
    this.mineEdge = false;
    this.placeEdge = false;
    this.slotQueue.length = 0;
    this.jumpQueued = false;
  }
}
