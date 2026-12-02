// Keyboard and pointer input. Held keys give steering and pedals; one-shot
// presses (start, restart, pause, mute) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost or counted twice.
// Holding the pointer down steers toward it, with the throttle held open, so
// the game is playable with the mouse alone.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);

export function createInput(canvas) {
  const keys = { left: false, right: false, up: false, down: false };
  let actions = 0;
  let pointerDown = false;
  let pointerX = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) keys.left = true;
    else if (RIGHT.has(event.code)) keys.right = true;
    else if (UP.has(event.code)) keys.up = true;
    else if (DOWN.has(event.code)) keys.down = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) keys.left = false;
    else if (RIGHT.has(event.code)) keys.right = false;
    else if (UP.has(event.code)) keys.up = false;
    else if (DOWN.has(event.code)) keys.down = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    keys.left = false;
    keys.right = false;
    keys.up = false;
    keys.down = false;
    pointerDown = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointerDown = true;
    pointerX = event.clientX;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
  });
  window.addEventListener('pointerup', () => {
    pointerDown = false;
  });

  return {
    /**
     * The player's pedals and steering for this frame. `playerX` is the
     * player's screen x, used to steer toward the pointer while it is held.
     */
    driving(playerX) {
      let steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      let throttle = keys.up ? 1 : 0;
      let brake = keys.down ? 1 : 0;
      if (pointerDown) {
        const rect = canvas.getBoundingClientRect();
        const scale = rect.width / canvas.width;
        const pointerLogicalX = (pointerX - rect.left) / scale;
        steer = Math.max(-1, Math.min(1, (pointerLogicalX - playerX) / 170));
        throttle = 0.75;
      }
      return { steer, throttle, brake };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
