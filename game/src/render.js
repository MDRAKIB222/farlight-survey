// Every pixel: the sector, the ship, the HUD, the log, the minimap and the
// screens. All motion reads the world's own clock, so a staged frame is the
// same frame every time it is taken.

import { FIELD, PALETTE, WORLD } from './config.js';
import { CLOUDS } from './sites.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** A small deterministic hash, so one site always draws the same craters. */
function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  // Three parallax star layers, fixed in world space; a fourth, screen-space
  // layer twinkles on the title screen.
  const stars = [];
  // Enough stars that any 1280x480 viewport holds dozens: one per ~8,000
  // square world units, in three layers (the layer only sets size).
  const starCount = Math.floor((WORLD.width * WORLD.height) / 8000);
  for (let i = 0; i < starCount; i += 1) {
    const layer = i % 3;
    stars.push({
      x: random.range(0, WORLD.width),
      y: random.range(0, WORLD.height),
      r: random.range(0.7, 1.7 + layer * 0.5),
      tw: random.range(0, Math.PI * 2),
      layer,
      warm: random.next() < 0.18,
    });
  }
  const nebulae = [];
  const nebulaColors = [PALETTE.nebulaA, PALETTE.nebulaB, PALETTE.nebulaC, PALETTE.nebulaB];
  // Broad colour washes: big enough that most viewports hold some of one.
  for (let i = 0; i < 12; i += 1) {
    nebulae.push({
      x: random.range(200, WORLD.width - 200),
      y: random.range(200, WORLD.height - 200),
      r: random.range(700, 1100),
      color: nebulaColors[i % nebulaColors.length],
    });
  }

  function view(state) {
    const scale = canvas.width / FIELD.width;
    const vw = canvas.width / scale;
    const vh = canvas.height / scale;
    const cx = Math.max(vw / 2, Math.min(WORLD.width - vw / 2, state.ship.x));
    const cy = Math.max(vh / 2, Math.min(WORLD.height - vh / 2, state.ship.y));
    return { scale, x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh };
  }

  function drawStars(v, t) {
    // Stars sit in world space; the camera transform places them.
    for (const star of stars) {
      const x = star.x;
      const y = star.y;
      if (x < v.x - 4 || x > v.x + v.w + 4 || y < v.y - 4 || y > v.y + v.h + 4) continue;
      const twinkle = 0.7 + 0.3 * Math.sin(t * 1.7 + star.tw);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = star.warm ? '#ffe9c4' : '#dfe9ff';
      ctx.beginPath();
      ctx.arc(x, y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawNebulae(v) {
    for (const neb of nebulae) {
      const x = neb.x;
      const y = neb.y;
      if (x < v.x - neb.r || x > v.x + v.w + neb.r || y < v.y - neb.r || y > v.y + v.h + neb.r) continue;
      const g = ctx.createRadialGradient(x, y, 0, x, y, neb.r);
      g.addColorStop(0, neb.color);
      g.addColorStop(1, 'rgba(5,7,15,0)');
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, neb.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGrid(v) {
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= WORLD.width; x += 400) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD.height);
    }
    for (let y = 0; y <= WORLD.height; y += 400) {
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD.width, y);
    }
    ctx.stroke();
    ctx.strokeStyle = '#1d2942';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, WORLD.width, WORLD.height);
  }

  function drawClouds(v, t) {
    for (const cloud of CLOUDS) {
      const x = cloud.x;
      const y = cloud.y;
      const pulse = 0.10 + 0.05 * Math.sin(t * 1.3 + cloud.x);
      const g = ctx.createRadialGradient(x, y, 0, x, y, cloud.radius);
      g.addColorStop(0, `rgba(229, 83, 75, ${pulse + 0.08})`);
      g.addColorStop(1, 'rgba(229, 83, 75, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, cloud.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 107, 94, 0.5)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, cloud.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255, 150, 140, 0.9)';
      ctx.font = '600 11px ' + 'system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RADIATION', x, y - cloud.radius - 8);
    }
  }

  function drawPlanet(site, x, y, t) {
    const r = site.radius;
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, site.accent);
    g.addColorStop(0.6, site.base);
    g.addColorStop(1, '#0a0d16');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // Bands on the big worlds, craters on the rocky ones — seeded by name.
    const rnd = mulberry(hashSeed(site.id));
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    if (site.kind === 'planet' && r >= 58) {
      for (let i = 0; i < 5; i += 1) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.05 + rnd() * 0.07})`;
        ctx.fillRect(x - r, y - r + rnd() * 2 * r, 2 * r, 4 + rnd() * 9);
      }
    } else if (site.kind === 'planet') {
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.beginPath();
        ctx.arc(x - r + rnd() * 2 * r, y - r + rnd() * 2 * r, 3 + rnd() * 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    if (site.rings) {
      ctx.strokeStyle = 'rgba(247, 224, 138, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.7, r * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(247, 224, 138, 0.35)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.85, r * 0.5, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawSite(site, v, t) {
    const x = site.x;
    const y = site.y;
    if (x < v.x - 200 || x > v.x + v.w + 200 || y < v.y - 200 || y > v.y + v.h + 200) return;
    if (site.kind === 'planet') {
      drawPlanet(site, x, y, t);
    } else if (site.kind === 'station') {
      ctx.strokeStyle = site.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, site.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 0.25);
      for (let i = 0; i < 4; i += 1) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = site.base;
        ctx.fillRect(-3, -site.radius, 6, site.radius * 2);
      }
      ctx.restore();
      ctx.fillStyle = site.accent;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (site.kind === 'derelict') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(0.5);
      ctx.fillStyle = '#7c8899';
      ctx.fillRect(-26, -8, 52, 16);
      ctx.fillStyle = '#5a6572';
      ctx.fillRect(10, -14, 22, 10);
      ctx.strokeStyle = PALETTE.danger;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-26, 8);
      ctx.lineTo(-10, -8);
      ctx.stroke();
      ctx.restore();
    } else if (site.kind === 'anomaly') {
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
      const g = ctx.createRadialGradient(x, y, 0, x, y, site.radius * 2.2);
      g.addColorStop(0, `rgba(185, 167, 255, ${0.55 + pulse * 0.3})`);
      g.addColorStop(1, 'rgba(185, 167, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, site.radius * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = site.accent;
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(x, y, site.radius * (0.5 + i * 0.35) + pulse * 6, t * 0.6 + i, t * 0.6 + i + Math.PI * 1.4);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, y, 4 + pulse * 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (site.kind === 'field') {
      const rnd = mulberry(hashSeed(site.id));
      for (let i = 0; i < 14; i += 1) {
        const ax = x + (rnd() - 0.5) * site.radius * 1.8;
        const ay = y + (rnd() - 0.5) * site.radius * 1.8;
        ctx.fillStyle = '#8a7a5c';
        ctx.beginPath();
        ctx.arc(ax, ay, 3 + rnd() * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(216, 198, 144, 0.4)';
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(x, y, site.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (site.kind === 'comet') {
      const tail = 90;
      const ang = Math.atan2(-2, 6);
      for (let i = 0; i < 12; i += 1) {
        const f = i / 12;
        ctx.fillStyle = `rgba(191, 233, 255, ${0.35 * (1 - f)})`;
        ctx.beginPath();
        ctx.arc(x - Math.cos(ang) * tail * f, y - Math.sin(ang) * tail * f, 8 * (1 - f) + 2, 0, Math.PI * 2);
        ctx.fill();
      }
      const g = ctx.createRadialGradient(x, y, 0, x, y, site.radius);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, site.base);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, site.radius * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else if (site.kind === 'ruin') {
      ctx.strokeStyle = site.accent;
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(x, y, site.radius * (0.45 + i * 0.28), Math.PI * (0.15 + i * 0.1), Math.PI * (0.85 - i * 0.05));
        ctx.stroke();
      }
      ctx.fillStyle = site.accent;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Labels: charted sites name themselves; revealed ones show a marker.
    ctx.textAlign = 'center';
    if (site.charted) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(site.name, x, y + site.radius + 18);
      ctx.fillStyle = PALETTE.data;
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText('✓ CHARTED', x, y + site.radius + 33);
    } else if (site.revealed) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(site.name + '  ·  ?', x, y + site.radius + 18);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText('dock in range + press E', x, y + site.radius + 33);
    }
  }

  function drawAsteroids(state, v) {
    for (const rock of state.asteroids) {
      const x = rock.x;
      const y = rock.y;
      if (x < v.x - 30 || x > v.x + v.w + 30 || y < v.y - 30 || y > v.y + v.h + 30) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rock.angle);
      ctx.fillStyle = rock.shade;
      ctx.beginPath();
      const n = 7;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        const rr = rock.radius * (0.75 + ((i * 37) % 10) / 40);
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawShip(state, v, t) {
    const ship = state.ship;
    const x = ship.x;
    const y = ship.y;
    const shakeX = state.shake > 0 ? (Math.sin(t * 47) * 3 * state.shake) : 0;
    const shakeY = state.shake > 0 ? (Math.cos(t * 39) * 3 * state.shake) : 0;
    ctx.save();
    ctx.translate(x + shakeX, y + shakeY);
    ctx.rotate(ship.angle + Math.PI / 2);
    // Engine flame when thrusting: visible thrust and drift.
    if (ship.thrusting) {
      const fl = 14 + Math.sin(t * 31) * 5;
      const g = ctx.createLinearGradient(0, 10, 0, 10 + fl);
      g.addColorStop(0, '#ffd97a');
      g.addColorStop(1, 'rgba(229, 83, 75, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-6, 10);
      ctx.lineTo(0, 10 + fl);
      ctx.lineTo(6, 10);
      ctx.closePath();
      ctx.fill();
    }
    // The SS Lumen: a dart with swept wings, gold trim, pale hull.
    ctx.fillStyle = '#dfe7f2';
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(10, 10);
    ctx.lineTo(4, 6);
    ctx.lineTo(0, 10);
    ctx.lineTo(-4, 6);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.scan;
    ctx.beginPath();
    ctx.arc(0, -4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Docking ring when a site is in reach.
    const near = state.sites.find((s) => Math.hypot(s.x - ship.x, s.y - ship.y) < 105);
    if (near && !near.charted) {
      ctx.strokeStyle = 'rgba(126, 231, 135, 0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(x, y, 30 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = PALETTE.data;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PRESS E TO DOCK', x, y - 40);
    }
  }

  function drawScan(state, v) {
    if (!state.scan) return;
    const f = state.scan.t / 1.4;
    const x = state.scan.x;
    const y = state.scan.y;
    ctx.strokeStyle = `rgba(126, 231, 226, ${0.9 * (1 - f)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 40 + f * 1100 * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(126, 231, 226, ${0.4 * (1 - f)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 40 + f * 1100 * 0.9 + 14, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawNav(state, v) {
    const target = state.sites.find((s) => s.id === state.navTarget);
    if (!target) return;
    const x = target.x;
    const y = target.y;
    const d = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
    const onScreen = x > v.x && x < v.x + v.w && y > v.y && y < v.y + v.h;
    if (onScreen) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      const r = target.radius + 12 + Math.sin(state.time * 3) * 3;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Off-screen: an edge arrow with the distance, pinned to the viewport edge.
      const cx = Math.max(v.x + 30, Math.min(v.x + v.w - 30, x));
      const cy = Math.max(v.y + 50, Math.min(v.y + v.h - 30, y));
      const ang = Math.atan2(y - cy, x - cx);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -9);
      ctx.lineTo(-8, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = PALETTE.gold;
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${target.name} · ${Math.round(d)}u`, cx, cy + 24);
    }
    // Route line from the ship to the target.
    ctx.strokeStyle = 'rgba(242, 201, 76, 0.25)';
    ctx.setLineDash([3, 9]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(state.ship.x, state.ship.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function bar(x, y, w, h, frac, color, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  function drawHud(state, charted, total, scoreValue) {
    const W = FIELD.width;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, W, 36);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 36.5);
    ctx.lineTo(W, 36.5);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.title;
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('FARLIGHT', 12, 19);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('SS LUMEN', 92, 19);
    // Fuel.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('FUEL', 168, 19);
    const fuelFrac = state.fuel / 100;
    bar(200, 12, 130, 12, fuelFrac, fuelFrac < 0.25 ? PALETTE.fuelLow : PALETTE.fuel, '#101827');
    ctx.fillStyle = state.fuel < 25 ? PALETTE.fuelLow : PALETTE.text;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText(`${Math.ceil(state.fuel)}`, 338, 19);
    // Resources.
    const items = [
      ['CREDITS', `${state.credits} CR`, PALETTE.credit],
      ['DATA', `${state.data}`, PALETTE.data],
      ['SCORE', `${scoreValue}`, PALETTE.text],
      ['SITES', `${charted}/${total}`, PALETTE.gold],
    ];
    let x = 400;
    for (const [label, value, color] of items) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText(label, x, 19);
      ctx.fillStyle = color;
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText(value, x + ctx.measureText(label).width + 8, 19);
      x += ctx.measureText(label).width + ctx.measureText(value).width + 34;
    }
    // Mission clock + speed, right side.
    const speed = Math.round(Math.hypot(state.ship.vx, state.ship.vy));
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(`SOL ${state.sol} · ${state.clock}`, W - 92, 19);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`SPEED ${speed} u/s`, W - 12, 19);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  function drawLog(state) {
    const W = FIELD.width;
    const x = W - 312;
    const y = 48;
    const w = 300;
    const ROW = 42;
    const rows = state.log.slice(0, 5);
    const h = 26 + rows.length * ROW;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText('DISCOVERY LOG', x + 12, y + 18);
    ctx.font = '11px system-ui, sans-serif';
    rows.forEach((entry, i) => {
      const top = y + 26 + i * ROW;
      const color = entry.kind === 'find' ? PALETTE.data : entry.kind === 'warn' ? PALETTE.danger : entry.kind === 'fuel' ? PALETTE.fuel : entry.kind === 'scan' ? PALETTE.scan : PALETTE.muted;
      ctx.fillStyle = color;
      ctx.fillText(`SOL ${entry.sol} ${entry.clock}`, x + 12, top + 11);
      ctx.fillStyle = PALETTE.text;
      // The text, wrapped to at most two lines with an ellipsis when cut.
      const words = entry.text.split(' ');
      const lines = [];
      let line = '';
      for (const word of words) {
        const test = line ? line + ' ' + word : word;
        if (ctx.measureText(test).width > w - 24 && line) {
          lines.push(line);
          line = word;
          if (lines.length === 2) break;
        } else line = test;
      }
      if (lines.length < 2 && line) lines.push(line);
      else if (lines.length === 2 && line) lines[1] += ' …';
      lines.forEach((text, j) => ctx.fillText(text, x + 12, top + 24 + j * 12));
    });
  }

  function drawMinimap(state) {
    const mw = 208;
    const mh = 142;
    const x = 12;
    const y = FIELD.height - mh - 12;
    const sx = mw / WORLD.width;
    const sy = mh / WORLD.height;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, mw, mh);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(x + 0.5, y + 0.5, mw, mh);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.fillText('MERIDIAN EXPANSE', x + 8, y + 14);
    for (const cloud of CLOUDS) {
      ctx.fillStyle = 'rgba(229, 83, 75, 0.25)';
      ctx.beginPath();
      ctx.arc(x + cloud.x * sx, y + cloud.y * sy, cloud.radius * sx, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const site of state.sites) {
      if (!site.revealed) continue;
      ctx.fillStyle = site.charted ? PALETTE.data : PALETTE.gold;
      ctx.beginPath();
      ctx.arc(x + site.x * sx, y + site.y * sy, site.charted ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Viewport rectangle, from the same clamp the camera uses.
    const vx = Math.max(0, Math.min(WORLD.width - FIELD.width, state.ship.x - FIELD.width / 2));
    const vy = Math.max(0, Math.min(WORLD.height - FIELD.height, state.ship.y - FIELD.height / 2));
    ctx.strokeStyle = 'rgba(232, 238, 247, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + vx * sx, y + vy * sy, FIELD.width * sx, FIELD.height * sy);
    // The ship.
    ctx.fillStyle = '#fff';
    ctx.save();
    ctx.translate(x + state.ship.x * sx, y + state.ship.y * sy);
    ctx.rotate(state.ship.angle + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4, 5);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText('● charted   ● known', x + 8, y + mh - 8);
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const W = FIELD.width;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 14, 26, 0.85)';
    const bw = 520;
    ctx.fillRect((W - bw) / 2, 52, bw, 58);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.5;
    ctx.strokeRect((W - bw) / 2 + 0.5, 52.5, bw, 58);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(state.banner.title, W / 2, 76);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(state.banner.sub, W / 2, 97);
    ctx.textAlign = 'left';
  }

  function drawHint() {
    ctx.fillStyle = 'rgba(8, 14, 26, 0.7)';
    ctx.fillRect(FIELD.width - 348, FIELD.height - 30, 336, 18);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('WASD thrust · SPACE scan · E dock · TAB next site · P pause', FIELD.width - 20, FIELD.height - 17);
    ctx.textAlign = 'left';
  }

  function drawTitle(state, best) {
    const W = FIELD.width;
    const H = FIELD.height;
    // A hero planet and the ship, behind the title.
    const g = ctx.createRadialGradient(W * 0.72, H * 0.42, 10, W * 0.72, H * 0.42, 190);
    g.addColorStop(0, '#7fd4ff');
    g.addColorStop(0.45, '#2f7fd0');
    g.addColorStop(1, '#0a0d16');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(W * 0.72, H * 0.42, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(W * 0.72, H * 0.42, 210, 52, -0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(5, 7, 15, 0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.title;
    ctx.font = '700 76px system-ui, sans-serif';
    ctx.fillText('FARLIGHT', W / 2, 150);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 21px system-ui, sans-serif';
    ctx.fillText('A SURVEY OF THE MERIDIAN EXPANSE', W / 2, 186);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Twelve sites. One ship. Fuel enough for the bold — if you spend it well.', W / 2, 220);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', W / 2, 292);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('WASD / arrows — thrust    ·    SPACE — scan    ·    E — dock & chart    ·    Click a site — set course', W / 2, 330);
    ctx.fillText('Chart all 12 sites before the 12-sol window closes. Fuel runs out and the survey ends.', W / 2, 356);
    if (best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.fillText(`BEST SURVEY SCORE: ${best}`, W / 2, 396);
    }
    ctx.fillStyle = PALETTE.dim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('SS LUMEN · Meridian Survey Authority · an original game — no network, no account, just the void', W / 2, 452);
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(5, 7, 15, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.fillText('PAUSED', FIELD.width / 2, 220);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('P or Esc to resume · the Expanse waits', FIELD.width / 2, 256);
    ctx.textAlign = 'left';
  }

  function rankTitle(charted, total) {
    if (charted >= total) return 'MASTER CARTOGRAPHER';
    if (charted >= 9) return 'SENIOR SURVEYOR';
    if (charted >= 6) return 'SURVEYOR';
    if (charted >= 3) return 'ROOKIE SCOUT';
    return 'DRIFTER';
  }

  function drawOver(state, charted, total, scoreValue, best) {
    // Solid: a results panel, so no world text or log line bleeds through.
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const W = FIELD.width;
    const title = state.over === 'complete' ? 'SURVEY COMPLETE' : state.over === 'stranded' ? 'STRANDED' : 'WINDOW CLOSED';
    const color = state.over === 'complete' ? PALETTE.gold : PALETTE.danger;
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.font = '700 46px system-ui, sans-serif';
    ctx.fillText(title, W / 2, 108);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(
      state.over === 'complete'
        ? 'Every site in the Meridian Expanse is charted. The Authority salutes you.'
        : state.over === 'stranded'
          ? 'Out of fuel, out of time — a rescue beacon burns, but the survey ends here.'
          : 'Twelve sols are gone. The survey closes on what you charted.',
      W / 2, 142,
    );
    const rows = [
      ['SITES CHARTED', `${charted} / ${total}`],
      ['SURVEY DATA', `${state.data}`],
      ['CREDITS', `${state.credits} CR`],
      ['SURVEY SCORE', `${scoreValue}`],
    ];
    if (state.over === 'complete') rows.push(['TIME BONUS', `+${state.timeBonus || 0}`]);
    rows.push(['RANK', rankTitle(charted, total)], ['BEST SCORE', `${Math.max(best, scoreValue)}`]);
    ctx.font = '600 15px system-ui, sans-serif';
    rows.forEach(([label, value], i) => {
      const y = 196 + i * 32;
      ctx.fillStyle = PALETTE.muted;
      ctx.textAlign = 'right';
      ctx.fillText(label, W / 2 - 12, y);
      ctx.fillStyle = label === 'RANK' ? PALETTE.gold : PALETTE.text;
      ctx.textAlign = 'left';
      ctx.fillText(value, W / 2 + 12, y);
    });
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRESS ENTER TO FLY AGAIN', W / 2, 420);
    ctx.textAlign = 'left';
  }

  function drawWorld(state) {
    const v = view(state);
    const t = state.time;
    ctx.save();
    ctx.scale(v.scale, v.scale);
    ctx.translate(-v.x, -v.y);
    ctx.fillStyle = PALETTE.space;
    ctx.fillRect(v.x - 4, v.y - 4, v.w + 8, v.h + 8);
    drawNebulae(v);
    drawStars(v, t);
    drawGrid(v);
    drawClouds(v, t);
    for (const site of state.sites) drawSite(site, v, t);
    drawAsteroids(state, v);
    drawScan(state, v);
    drawShip(state, v, t);
    drawNav(state, v);
    ctx.restore();
  }

  return {
    /** Paint one frame. `screen` is one of the SCREEN_* constants. */
    draw(state, screen, best, charted, total, scoreValue) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = PALETTE.space;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (screen === SCREEN_TITLE) {
        drawWorld(state);
        ctx.fillStyle = 'rgba(5, 7, 15, 0.62)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.scale(canvas.width / FIELD.width, canvas.width / FIELD.width);
        drawTitle(state, best);
        ctx.restore();
        return;
      }
      if (screen === SCREEN_OVER) {
        // The over screen is a solid results panel on its own: no world,
        // HUD, log, minimap or hint under it to bleed through.
        ctx.save();
        ctx.scale(canvas.width / FIELD.width, canvas.width / FIELD.width);
        drawOver(state, charted, total, scoreValue, best);
        ctx.restore();
        return;
      }
      drawWorld(state);
      ctx.save();
      ctx.scale(canvas.width / FIELD.width, canvas.width / FIELD.width);
      drawHud(state, charted, total, scoreValue);
      drawLog(state);
      drawMinimap(state);
      // The banner is a play-screen moment: the over screen has its own title.
      if (screen === SCREEN_PLAY) drawBanner(state);
      drawHint();
      if (screen === SCREEN_PAUSED) drawPaused();
      ctx.restore();
    },
    /** World position of a canvas pixel, for click-to-navigate. */
    toWorld(state, px, py) {
      const v = view(state);
      return { x: v.x + (px / canvas.width) * v.w, y: v.y + (py / canvas.height) * v.h };
    },
    /** The viewport rectangle in world units, for click hit-testing. */
    view,
  };
}
