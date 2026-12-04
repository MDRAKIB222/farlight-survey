// A tiny seeded random source, so one seed always builds the same sector:
// the same starfield, the same drifting rocks, the same comet path.

export function createRandom(seed) {
  let a = seed >>> 0;
  const initial = a;
  return {
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + this.next() * (max - min);
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
    /** Rewind the stream to the seed it was made with. */
    reset() {
      a = initial;
    },
  };
}
