// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and survey over.
//
// ?seed=N fixes the sector. ?shot=start|play|discovery|complete (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { chartedCount, createWorld, EVENT_CHARTED, EVENT_FUEL, EVENT_HIT, EVENT_OVER, EVENT_SCAN, reset, score, step } from './world.js';
import { ACTION_CONFIRM, ACTION_CYCLE, ACTION_DOCK, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { deniedBuzz, discoverChime, dockClunk, hitThud, scanPing, unlockAudio } from './audio.js';
import { SITES } from './sites.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const renderer = createRenderer(canvas, random);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function fitCanvas() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function runShot(name) {
  fitCanvas();
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, chartedCount(world), SITES.length, score(world));
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each find.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    reset(world);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey the Meridian Expanse — twelve sites, twelve sols.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const value = score(world);
    if (value > best) {
      best = value;
      saveBest(best);
    }
    announce(world.state.over === 'complete' ? `Survey complete. Score ${value}.` : `Survey over. Score ${value}. Best ${best}.`);
  }

  function cycleTarget() {
    const revealed = world.state.sites.filter((s) => s.revealed && !s.charted);
    if (revealed.length === 0) return;
    const current = revealed.findIndex((s) => s.id === world.state.navTarget);
    const next = revealed[(current + 1) % revealed.length];
    world.state.navTarget = next.id;
    announce(`Course set for ${next.name}.`);
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    unlockAudio();
    if (screen !== SCREEN_PLAY) return;
    const pos = renderer.toWorld(world.state, click.x * (canvas.width / window.innerWidth), click.y * (canvas.height / window.innerHeight));
    let nearest = null;
    let nearestD = 70;
    for (const site of world.state.sites) {
      if (!site.revealed) continue;
      const d = Math.hypot(site.x - pos.x, site.y - pos.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = site;
      }
    }
    world.state.navTarget = nearest ? nearest.id : null;
    if (nearest) announce(`Course set for ${nearest.name}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM) {
      unlockAudio();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_CYCLE && screen === SCREEN_PLAY) cycleTarget();
  }

  function playStep(actions, firstStep) {
    const thrust = input.thrust();
    const events = step(world, STEP, {
      tx: thrust.tx,
      ty: thrust.ty,
      scan: firstStep && Boolean(actions & ACTION_SCAN),
      dock: firstStep && Boolean(actions & ACTION_DOCK),
    });
    if (events & EVENT_SCAN) scanPing();
    if (events & EVENT_CHARTED) discoverChime();
    if (events & EVENT_FUEL) dockClunk();
    if (events & EVENT_HIT) hitThud();
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_CHARTED) announce(`Charted. ${chartedCount(world)} of ${SITES.length} sites. Score ${score(world)}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    fitCanvas();
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Actions are taken once per frame and shared: scan and dock fire on the
    // first fixed sub-step only, so one press is one pulse, one docking.
    const actions = input.takeActions();
    handleActions(actions);
    handleClick();
    if (screen === SCREEN_TITLE) {
      // The title idles over a living sector: the ship drifts, the stars twinkle.
      while (accumulator >= STEP) {
        step(world, STEP, { tx: 0, ty: 0, scan: false, dock: false });
        accumulator -= STEP;
        if (world.state.over) reset(world);
      }
    } else if (screen === SCREEN_PLAY) {
      let firstStep = true;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        playStep(actions, firstStep);
        firstStep = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, chartedCount(world), SITES.length, score(world));
  }

  // Leaving the tab pauses a running game rather than letting fuel burn unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Farlight. Press Enter or click to launch the survey.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
