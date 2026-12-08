// Keyboard + mouse input. Movement keys give a direction vector; Space passes,
// Shift shoots, a mouse click passes toward the cursor, Enter confirms menus,
// P pauses. Actions are edge-triggered and consumed once per step.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT = 8;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mousePass = false;

  function keyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.key.toLowerCase());
    if (e.key === 'Enter' || e.key === ' ') actions |= ACTION_CONFIRM;
    if (e.key.toLowerCase() === 'p') actions |= ACTION_PAUSE;
    if (e.key === ' ') actions |= ACTION_PASS;
    if (e.key === 'Shift') actions |= ACTION_SHOOT;
  }
  function keyUp(e) {
    keys.delete(e.key.toLowerCase());
  }
  function mouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((e.clientX - rect.left) / rect.width) * 1280;
    mouseY = ((e.clientY - rect.top) / rect.height) * 720;
  }
  function mouseDown(e) {
    mouseMove(e);
    mousePass = true;
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mousedown', mouseDown);

  return {
    /** Movement direction this frame, normalised (-1..1 on each axis). */
    direction() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      if (x !== 0 && y !== 0) {
        x *= 0.7071;
        y *= 0.7071;
      }
      return { x, y };
    },
    sprinting() {
      return keys.has('shift');
    },
    mouse() {
      return { x: mouseX, y: mouseY, pass: mousePass };
    },
    takeMousePass() {
      const p = mousePass;
      mousePass = false;
      return p;
    },
    /** Edge-triggered actions since the last call. */
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
  };
}
