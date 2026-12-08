// input.js — keyboard (WASD/arrows, Space pass, Shift shoot) and mouse
// (click = pass toward the cursor, or aim in a penalty). One poll per frame.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
    this._passQueued = false;
    this._shootQueued = false;
    this._confirmQueued = false;
    this.canvas = canvas;
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.key.toLowerCase());
      if (e.key === ' ') this._passQueued = true;
      if (e.key === 'Shift') this._shootQueued = true;
      if (e.key === 'Enter') this._confirmQueued = true;
    };
    this._onKeyUp = (e) => this.keys.delete(e.key.toLowerCase());
    this._onMouse = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      this.mouse.x = (e.clientX - rect.left) * scaleX;
      this.mouse.y = (e.clientY - rect.top) * scaleY;
    };
    this._onClick = (e) => {
      this._onMouse(e);
      this.mouse.clicked = true;
      this.mouse.clickX = this.mouse.x;
      this.mouse.clickY = this.mouse.y;
      this._passQueued = true;
      this._confirmQueued = true;
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    canvas.addEventListener('mousemove', this._onMouse);
    canvas.addEventListener('click', this._onClick);
  }

  /** Movement vector from WASD / arrow keys, normalised. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    const len = Math.hypot(x, y);
    return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  /** Aim cell (0..2, 0..2) for a penalty, from mouse position or arrow keys. */
  aimCell(defaultCell) {
    const cell = { ...defaultCell };
    if (this.keys.has('arrowleft')) cell.col = 0;
    if (this.keys.has('arrowright')) cell.col = 2;
    if (this.keys.has('arrowup')) cell.row = 0;
    if (this.keys.has('arrowdown')) cell.row = 2;
    return cell;
  }

  /** Drain one frame's worth of queued actions. */
  poll() {
    const out = {
      pass: this._passQueued,
      shoot: this._shootQueued,
      confirm: this._confirmQueued,
      mouseClicked: this.mouse.clicked,
      clickX: this.mouse.clickX,
      clickY: this.mouse.clickY,
      mouseX: this.mouse.x,
      mouseY: this.mouse.y,
    };
    this._passQueued = false;
    this._shootQueued = false;
    this._confirmQueued = false;
    this.mouse.clicked = false;
    return out;
  }

  pressed(key) {
    return this.keys.has(key.toLowerCase());
  }
}
