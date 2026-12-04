// Keyboard and mouse, read once a frame. Keys give a thrust vector; Space,
// E, P and Enter are edge-triggered actions. A mouse click is reported in
// canvas pixels — the caller turns it into a world position.

import { KEYS } from './config.js';

const ACTION_SCAN = 1;
const ACTION_DOCK = 2;
const ACTION_PAUSE = 4;
const ACTION_CONFIRM = 8;
const ACTION_CYCLE = 16;

export { ACTION_SCAN, ACTION_DOCK, ACTION_PAUSE, ACTION_CONFIRM, ACTION_CYCLE };

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let click = null;
  let clicked = false;

  function is(codeList) {
    return codeList.some((code) => held.has(code));
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Tab') event.preventDefault();
    if (event.code === 'Space') event.preventDefault();
    if (held.has(event.code)) return;
    held.add(event.code);
    if (KEYS.scan.includes(event.code)) actions |= ACTION_SCAN;
    if (KEYS.dock.includes(event.code)) actions |= ACTION_DOCK;
    if (KEYS.pause.includes(event.code)) actions |= ACTION_PAUSE;
    if (KEYS.confirm.includes(event.code)) actions |= ACTION_CONFIRM;
    if (KEYS.cycle.includes(event.code)) actions |= ACTION_CYCLE;
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    clicked = true;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Thrust vector from the held keys, -1..1 on each axis. */
    thrust() {
      let tx = 0;
      let ty = 0;
      if (is(KEYS.left)) tx -= 1;
      if (is(KEYS.right)) tx += 1;
      if (is(KEYS.up)) ty -= 1;
      if (is(KEYS.down)) ty += 1;
      return { tx, ty };
    },
    /** Actions pressed since the last call; each is reported once. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The latest click in canvas pixels, once; null after it is taken. */
    takeClick() {
      if (!clicked) return null;
      clicked = false;
      return click;
    },
  };
}
