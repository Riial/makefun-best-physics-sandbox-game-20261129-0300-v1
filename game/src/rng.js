// rng.js — seeded RNG (mulberry32). Determinism: the same seed + the same
// inputs always give the same simulation, so staged screenshots repeat.
export function createRandom(seed) {
  let a = seed >>> 0;
  return {
    next() {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(lo, hi) { return lo + this.next() * (hi - lo); },
    pick(arr) { return arr[Math.floor(this.next() * arr.length)]; },
  };
}
