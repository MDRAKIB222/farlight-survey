// Sound, synthesized: no audio files, no network. Every call is guarded, so
// a browser without audio (or a screenshot run) simply stays silent.

let ctx = null;
let muted = false;

function ensure() {
  if (ctx || muted) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      muted = true;
      return null;
    }
    ctx = new AC();
  } catch {
    muted = true;
    return null;
  }
  return ctx;
}

function tone(freq, seconds, type, gainValue, when = 0) {
  const ac = ensure();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ac.currentTime + when);
    gain.gain.linearRampToValueAtTime(gainValue, ac.currentTime + when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + when + seconds);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(ac.currentTime + when);
    osc.stop(ac.currentTime + when + seconds + 0.05);
  } catch {
    // Sound is garnish; a failure never breaks the game.
  }
}

/** Call from a user gesture so the browser lets audio start. */
export function unlockAudio() {
  const ac = ensure();
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
}

/** A sonar ping when a scan goes out. */
export function scanPing() {
  tone(880, 0.5, 'sine', 0.08);
  tone(1320, 0.4, 'sine', 0.05, 0.12);
}

/** Two rising notes when a site is charted. */
export function discoverChime() {
  tone(523, 0.35, 'triangle', 0.1);
  tone(784, 0.5, 'triangle', 0.1, 0.14);
  tone(1047, 0.6, 'sine', 0.07, 0.28);
}

/** A low clunk for docking and refuelling. */
export function dockClunk() {
  tone(180, 0.18, 'square', 0.06);
  tone(120, 0.25, 'square', 0.05, 0.08);
}

/** A dull thud for an asteroid hit. */
export function hitThud() {
  tone(90, 0.3, 'sawtooth', 0.1);
}

/** A short buzz when an action cannot happen. */
export function deniedBuzz() {
  tone(140, 0.15, 'square', 0.05);
}
