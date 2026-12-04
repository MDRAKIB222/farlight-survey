// The screenshot scenes behind ?shot=start|play|discovery|complete. Each one
// plays the real rules forward from a fresh world for a fixed number of steps,
// steered by an autopilot (a PD controller toward the next site, scanning
// when it can, docking when it is close and slow), so the frame is what a
// real game looks like and the same seed always gives the same frame.

import { SCAN, SHIP, STEP } from './config.js';
import { EVENT_CHARTED, EVENT_OVER, chartedCount, reset, siteById, step } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const DISCOVERY_LIMIT_SECONDS = 90;
const PLAY_LIMIT_SECONDS = 90;
const SCAN_LIMIT_SECONDS = 420;
const COMPLETE_LIMIT_SECONDS = 600;

/**
 * Steer toward `target`: desired velocity scales with distance, thrust is the
 * PD correction toward it, clamped to the -1..1 the world takes.
 */
function pilotTo(state, target) {
  const dx = target.x - state.ship.x;
  const dy = target.y - state.ship.y;
  const dist = Math.hypot(dx, dy) || 1;
  const want = Math.min(SHIP.maxSpeed * 0.9, dist * 0.9);
  const dvx = (dx / dist) * want - state.ship.vx;
  const dvy = (dy / dist) * want - state.ship.vy;
  // Thrust is acceleration over SHIP.accel: a velocity error of one full
  // accel-second is full thrust, smaller errors throttle down smoothly.
  const k = 3 / SHIP.accel;
  return {
    tx: Math.max(-1, Math.min(1, dvx * k)),
    ty: Math.max(-1, Math.min(1, dvy * k)),
  };
}

/** The nearest planet the autopilot still has to chart. */
function nextPlanet(world) {
  const state = world.state;
  let best = null;
  let bestD = Infinity;
  for (const site of state.sites) {
    if (site.charted || site.kind !== 'planet') continue;
    const d = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}

/** The nearest site the autopilot still has to chart. */
function nextTarget(world) {
  const state = world.state;
  let best = null;
  let bestD = Infinity;
  for (const site of state.sites) {
    if (site.charted) continue;
    const d = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}

/** One autopilot step: fly at the target, scan when something is near and unknown, dock when close and slow. */
function autopilotStep(world, target) {
  const state = world.state;
  const input = { tx: 0, ty: 0, scan: false, dock: false };
  if (!target) return input;
  const d = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
  const speed = Math.hypot(state.ship.vx, state.ship.vy);
  if (d < 100 && speed < 85) {
    input.dock = true;
    return input;
  }
  const steer = pilotTo(state, target);
  input.tx = steer.tx;
  input.ty = steer.ty;
  const unknownNear = state.sites.some((s) => !s.revealed && Math.hypot(s.x - state.ship.x, s.y - state.ship.y) < SCAN.range);
  if (unknownNear && state.scanCooldown <= 0 && state.fuel > 10) input.scan = true;
  return input;
}

/** Refuel stop when the tanks run low: Port Meridian, or Tessel's free skim. */
function refuelTarget(world) {
  const state = world.state;
  const port = siteById(world, 'port-meridian');
  const tessel = siteById(world, 'tessel');
  const dp = Math.hypot(port.x - state.ship.x, port.y - state.ship.y);
  const dt = Math.hypot(tessel.x - state.ship.x, tessel.y - state.ship.y);
  if (tessel.harvestArmed && dt < dp) return tessel;
  return port;
}

function playFor(world, seconds, chooseTarget) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const target = chooseTarget(world);
    const events = step(world, STEP, autopilotStep(world, target));
    if (events & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Any other name stages the title.
 */
export function stageShot(name, world) {
  reset(world);
  if (name === 'play') {
    // Fly the survey, then stop a beat after a discovery: the ship is
    // pulling away from the planet it just charted, mid-thrust with the
    // banner still up — the frame holds the ship in open space, not docked
    // against the planet where it vanishes at sheet size.
    let chartedAt = -1;
    const steps = Math.floor(PLAY_LIMIT_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) {
      const target = nextPlanet(world) ?? nextTarget(world);
      const events = step(world, STEP, autopilotStep(world, target));
      if (events & EVENT_OVER) break;
      if (events & EVENT_CHARTED) chartedAt = world.state.time;
      // A beat after the third chart the ship is clear of the planet,
      // thrusting for the next one, banner still lit.
      if (chartedAt >= 0 && chartedCount(world) >= 3 && world.state.time - chartedAt > 1.2) break;
    }
    // A fresh scan ring for the frame, as if the pulse just went out.
    world.state.scan = { x: world.state.ship.x, y: world.state.ship.y, t: 0.15 };
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'scan') {
    // Fly past the anomaly and break once the ship is beyond it: the
    // anomaly sits down-left in the frame (clear of the log panel), the
    // ship is mid-thrust at the centre, and the ring reaches the site.
    // Aiming past the site — not at it — means the ship never docks there.
    const anomaly = siteById(world, 'pale-signal');
    const flyPast = { x: anomaly.x + 420, y: anomaly.y - 260 };
    let closest = Infinity;
    const steps = Math.floor(SCAN_LIMIT_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) {
      let target = flyPast;
      if (world.state.fuel < 35) target = refuelTarget(world);
      const events = step(world, STEP, autopilotStep(world, target));
      if (events & EVENT_OVER) break;
      const d = Math.hypot(anomaly.x - world.state.ship.x, anomaly.y - world.state.ship.y);
      if (d < closest) closest = d;
      // Break once the ship is pulling away past the anomaly — the site
      // then sits down-left in the frame, clear of the log panel, with its
      // label inside the frame.
      if (closest < 300 && d > closest + 60) {
        // A fresh ring, mid-pulse, for the frame.
        world.state.scan = { x: world.state.ship.x, y: world.state.ship.y, t: 0.5 };
        break;
      }
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'discovery') {
    // Fly to the nearest unknown site and stop the moment it is charted, so
    // the discovery banner is still up and the log names the find.
    const before = world.state.sites.filter((s) => s.charted).length;
    const steps = Math.floor(DISCOVERY_LIMIT_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) {
      const target = nextTarget(world);
      const events = step(world, STEP, autopilotStep(world, target));
      if (events & EVENT_OVER) break;
      if (world.state.sites.filter((s) => s.charted).length > before) break;
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }
  if (name === 'complete') {
    // A full survey: nearest-neighbour route, refuelling when the tanks run low.
    const steps = Math.floor(COMPLETE_LIMIT_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) {
      let target = nextTarget(world);
      if (world.state.fuel < 35 && target) target = refuelTarget(world);
      const events = step(world, STEP, autopilotStep(world, target));
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: 0 };
  }
  playFor(world, START_SECONDS, () => null);
  return { screen: SCREEN_TITLE, best: 0 };
}
