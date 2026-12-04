// FARLIGHT — tuning numbers, palette and keys in one place.
// The playfield is a fixed 1280x480 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 480 };

/** The survey sector the ship flies in, in world units. */
export const WORLD = { width: 7200, height: 5200 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One mission sol, in sim-seconds; the survey window lasts MISSION_SOLS sols. */
export const SOL_SECONDS = 60;
export const MISSION_SOLS = 12;

export const SHIP = {
  radius: 13,
  accel: 220,
  maxSpeed: 150,
  drag: 0.55,
  /** Fuel burned per second at full thrust. */
  thrustFuel: 1.6,
  /** Fuel burned by one scan pulse. */
  scanFuel: 3,
  /** Fuel lost on an asteroid hit. */
  hitFuel: 8,
  /** Extra fuel drained per second inside a radiation cloud. */
  radiationFuel: 1.6,
  startFuel: 100,
  maxFuel: 100,
  startCredits: 60,
};

export const SCAN = {
  /** How far a scan pulse reaches, in world units. */
  range: 1500,
  /** How long the pulse ring is drawn, in seconds. */
  ringSeconds: 1.4,
};

export const DOCK = {
  /** How close the ship must be to chart a site. */
  range: 105,
  /** How slow the ship must be to dock. */
  maxSpeed: 90,
};

export const FUEL_STATION = {
  /** Credits a full refuel at Port Meridian costs. */
  price: 40,
  /** Fuel harvested from Tessel per visit. */
  harvest: 40,
};

export const PALETTE = {
  space: '#05070f',
  nebulaA: '#2a1b4d',
  nebulaB: '#0d3a44',
  nebulaC: '#3d1f33',
  grid: '#141c2e',
  panel: 'rgba(8, 14, 26, 0.82)',
  panelEdge: '#2b3d5c',
  text: '#e8eef7',
  muted: '#8fa0b8',
  dim: '#5d6c84',
  gold: '#f2c94c',
  fuel: '#4fc3f7',
  fuelLow: '#e5534b',
  data: '#7ee787',
  credit: '#f2c94c',
  danger: '#ff6b5e',
  scan: '#7ee7e2',
  title: '#ffd97a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best survey score is kept between visits (this browser only). */
export const BEST_KEY = 'farlight.best';

/** Key bindings: thrust, scan, dock, pause, confirm. */
export const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  scan: ['Space'],
  dock: ['KeyE'],
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter', 'Space'],
  cycle: ['Tab'],
};
