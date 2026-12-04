// The survey itself: ship physics, fuel, scanning, docking, the log, and how
// a run ends. Everything here runs on fixed steps from a seeded random source,
// so one seed always plays the same sector.

import { DOCK, FUEL_STATION, MISSION_SOLS, SCAN, SHIP, SOL_SECONDS, WORLD } from './config.js';
import { CLOUDS, LAUNCH, SITES } from './sites.js';

export const EVENT_CHARTED = 1;
export const EVENT_SCAN = 2;
export const EVENT_HIT = 4;
export const EVENT_FUEL = 8;
export const EVENT_OVER = 16;

const ASTEROID_COUNT = 16;

/** A log line, stamped with the mission clock. */
function logLine(state, kind, text) {
  state.log.unshift({ sol: state.sol, clock: state.clock, kind, text });
  if (state.log.length > 40) state.log.length = 40;
}

export function createWorld(random) {
  const asteroids = [];
  for (let i = 0; i < ASTEROID_COUNT; i += 1) {
    // Rocks cluster around the Shatter and drift everywhere else, thinly.
    const nearShatter = i < 10;
    const cx = nearShatter ? 5800 : random.range(300, WORLD.width - 300);
    const cy = nearShatter ? 3300 : random.range(300, WORLD.height - 300);
    asteroids.push({
      x: cx + random.range(-260, 260),
      y: cy + random.range(-260, 260),
      vx: random.range(-14, 14),
      vy: random.range(-10, 10),
      radius: random.range(9, 22),
      spin: random.range(-0.6, 0.6),
      angle: random.range(0, Math.PI * 2),
      shade: random.pick(['#6b5d43', '#7a6a50', '#5d5340']),
    });
  }
  // The comet's tail is seeded once; the comet itself drifts on its own track.
  const cometSeeds = [];
  for (let i = 0; i < 26; i += 1) cometSeeds.push({ dx: random.range(-70, 10), dy: random.range(-16, 16), r: random.range(2, 7) });

  const state = {
    time: 0,
    sol: 1,
    clock: '00:00',
    ship: { x: LAUNCH.x, y: LAUNCH.y, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false },
    fuel: SHIP.startFuel,
    credits: SHIP.startCredits,
    data: 0,
    sites: SITES.map((site) => ({ ...site, charted: site.id === 'port-meridian', revealed: site.id === 'port-meridian', harvestArmed: true })),
    log: [],
    asteroids,
    cometSeeds,
    comet: { x: 5240, y: 1240, vx: 6, vy: -2 },
    scan: null,
    scanCooldown: 0,
    harvests: 0,
    timeBonus: 0,
    banner: null,
    over: null,
    hitCooldown: 0,
    shake: 0,
    navTarget: null,
  };
  logLine(state, 'info', 'Launched from Port Meridian. Survey the Expanse — 11 sites unknown.');
  return { state, random };
}

export function siteById(world, id) {
  return world.state.sites.find((site) => site.id === id) ?? null;
}

export function chartedCount(world) {
  return world.state.sites.filter((site) => site.charted).length;
}

export function score(world) {
  // Data + credits, plus the time bonus once the survey is complete: a fast
  // survey pays, so the 12-sol window matters and ceiling ties break.
  return world.state.data + world.state.credits + (world.state.timeBonus || 0);
}

export function solClock(world) {
  return `SOL ${world.state.sol} · ${world.state.clock}`;
}

function setClock(state) {
  state.sol = Math.min(MISSION_SOLS, Math.floor(state.time / SOL_SECONDS) + 1);
  const within = Math.floor(state.time % SOL_SECONDS);
  state.clock = `${String(Math.floor(within / 60)).padStart(2, '0')}:${String(within % 60).padStart(2, '0')}`;
}

function inCloud(state, x, y) {
  return CLOUDS.some((cloud) => {
    const dx = x - cloud.x;
    const dy = y - cloud.y;
    return dx * dx + dy * dy < cloud.radius * cloud.radius;
  });
}

function nearestSiteInRange(state, range) {
  let best = null;
  let bestD = range;
  for (const site of state.sites) {
    const dx = site.x - state.ship.x;
    const dy = site.y - state.ship.y;
    const d = Math.hypot(dx, dy);
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}

/**
 * One fixed step. `input` is { tx, ty, scan, dock } — thrust as a -1..1 vector
 * (from keys or from the shot autopilot), scan and dock as edge triggers.
 * Returns an event bitmask.
 */
export function step(world, dt, input) {
  const state = world.state;
  if (state.over) return 0;
  let events = 0;
  state.time += dt;
  setClock(state);
  if (state.time >= MISSION_SOLS * SOL_SECONDS) {
    state.over = 'window';
    logLine(state, 'warn', 'Survey window closed. The Meridian Expanse keeps its secrets.');
    return events | EVENT_OVER;
  }

  const ship = state.ship;
  const mag = Math.hypot(input.tx, input.ty);
  ship.thrusting = mag > 0.05 && state.fuel > 0;
  if (ship.thrusting) {
    const nx = input.tx / (mag || 1);
    const ny = input.ty / (mag || 1);
    const power = Math.min(1, mag);
    ship.vx += nx * SHIP.accel * power * dt;
    ship.vy += ny * SHIP.accel * power * dt;
    ship.angle = Math.atan2(ship.vy, ship.vx);
    state.fuel = Math.max(0, state.fuel - SHIP.thrustFuel * power * dt);
  }
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.width - 40) { ship.x = WORLD.width - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.height - 40) { ship.y = WORLD.height - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }

  if (inCloud(state, ship.x, ship.y)) {
    state.fuel = Math.max(0, state.fuel - SHIP.radiationFuel * dt);
    if (state.fuel < 20 && Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) {
      logLine(state, 'warn', 'Radiation! Fuel bleeding — get clear of the cloud.');
    }
  }

  // The comet drifts on its track, tail and all.
  state.comet.x += state.comet.vx * dt;
  state.comet.y += state.comet.vy * dt;
  if (state.comet.x > WORLD.width - 200 || state.comet.x < 200) state.comet.vx *= -1;
  if (state.comet.y > WORLD.height - 200 || state.comet.y < 200) state.comet.vy *= -1;
  const cometSite = siteById(world, 'long-winter');
  if (cometSite) { cometSite.x = state.comet.x; cometSite.y = state.comet.y; }

  // Asteroids drift; a hit costs fuel and knocks the ship.
  state.hitCooldown = Math.max(0, state.hitCooldown - dt);
  state.shake = Math.max(0, state.shake - dt * 2.2);
  for (const rock of state.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.angle += rock.spin * dt;
    if (rock.x < 20 || rock.x > WORLD.width - 20) rock.vx *= -1;
    if (rock.y < 20 || rock.y > WORLD.height - 20) rock.vy *= -1;
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const d = Math.hypot(dx, dy);
    if (d < rock.radius + SHIP.radius && state.hitCooldown <= 0) {
      state.fuel = Math.max(0, state.fuel - SHIP.hitFuel);
      ship.vx = (dx / (d || 1)) * 180;
      ship.vy = (dy / (d || 1)) * 180;
      state.hitCooldown = 1.2;
      state.shake = 0.6;
      logLine(state, 'warn', 'Hull strike — asteroid impact, −8 fuel.');
      events |= EVENT_HIT;
    }
  }

  // Scan pulse: reveals what is near, and says so in the log.
  state.scanCooldown = Math.max(0, state.scanCooldown - dt);
  if (input.scan && state.scanCooldown <= 0 && state.fuel >= SHIP.scanFuel) {
    state.fuel -= SHIP.scanFuel;
    state.scanCooldown = 1.2;
    state.scan = { x: ship.x, y: ship.y, t: 0 };
    let found = [];
    for (const site of state.sites) {
      if (site.revealed) continue;
      const d = Math.hypot(site.x - ship.x, site.y - ship.y);
      if (d <= SCAN.range) {
        site.revealed = true;
        found.push(site.name);
      }
    }
    // Name a lone find: the log reads as a survey, not a copy-paste.
    logLine(state, 'scan', found.length === 1 ? `Scan: ${found[0]} on the chart.` : found.length > 1 ? `Scan: ${found.length} new contacts on the chart.` : 'Scan: nothing new in range. Push further out.');
    events |= EVENT_SCAN;
  }
  if (state.scan) {
    state.scan.t += dt;
    if (state.scan.t > SCAN.ringSeconds) state.scan = null;
  }
  if (state.banner && state.time > state.banner.until) state.banner = null;

  // Dock: chart what is close and slow, refuel at home, harvest at Tessel.
  if (input.dock) {
    const site = nearestSiteInRange(state, DOCK.range);
    const slow = Math.hypot(ship.vx, ship.vy) < DOCK.maxSpeed;
    if (site && slow) {
      if (site.id === 'port-meridian') {
        if (state.credits >= FUEL_STATION.price && state.fuel < SHIP.maxFuel) {
          state.credits -= FUEL_STATION.price;
          state.fuel = SHIP.maxFuel;
          logLine(state, 'fuel', 'Refuelled at Port Meridian — tanks full, −40 CR.');
          events |= EVENT_FUEL;
        } else if (state.fuel >= SHIP.maxFuel) {
          logLine(state, 'info', 'Tanks already full. The Expanse is waiting.');
        } else {
          logLine(state, 'warn', 'Not enough credits to refuel — chart something first.');
        }
      } else if (site.id === 'tessel' && site.harvestArmed && state.harvests < 2 && state.fuel < SHIP.maxFuel) {
        // Tessel's easy helium-3 is a lifeline, not a tap: twice a run, then
        // the giant gives no more and Port Meridian's refuel matters again.
        site.harvestArmed = false;
        state.harvests += 1;
        state.fuel = Math.min(SHIP.maxFuel, state.fuel + FUEL_STATION.harvest);
        logLine(state, 'fuel', state.harvests >= 2 ? 'Skimmed helium-3 from Tessel — +40 fuel. The easy helium-3 is spent now.' : 'Skimmed helium-3 from Tessel — +40 fuel.');
        events |= EVENT_FUEL;
      } else if (!site.charted) {
        site.charted = true;
        state.data += site.data;
        state.credits += site.credits;
        logLine(state, 'find', `Charted ${site.name} — ${site.blurb}`);
        state.banner = { title: `DISCOVERED: ${site.name}`, sub: `${site.kind.toUpperCase()} · +${site.data} DATA · +${site.credits} CR`, until: state.time + 3.2 };
        events |= EVENT_CHARTED;
        if (chartedCount(world) >= SITES.length) {
          // A fast survey pays: +1 per 10 s of window left, so finishing
          // early beats finishing late and the window is a real constraint.
          state.timeBonus = Math.floor((MISSION_SOLS * SOL_SECONDS - state.time) / 10);
          state.over = 'complete';
          logLine(state, 'find', 'Survey complete — every site in the Meridian Expanse is charted.');
          return events | EVENT_OVER;
        }
      }
    }
  }
  // Leaving Tessel re-arms its harvest — while the run still has skims left.
  const tessel = siteById(world, 'tessel');
  if (tessel && !tessel.harvestArmed && state.harvests < 2) {
    const d = Math.hypot(ship.x - tessel.x, ship.y - tessel.y);
    if (d > 420) tessel.harvestArmed = true;
  }

  if (state.fuel <= 0) {
    state.fuel = 0;
    state.over = 'stranded';
    logLine(state, 'warn', 'Fuel exhausted — drifting. A rescue beacon is lit, but the survey ends here.');
    return events | EVENT_OVER;
  }
  return events;
}

/** Reset the world to launch, in the same sector as it started. */
export function reset(world) {
  world.random.reset();
  const fresh = createWorld(world.random);
  world.state = fresh.state;
}
