// Seeded random numbers. The simulation uses Mulberry32 for every choice it makes;
// the map uses the Park-Miller "minimal standard" generator, so a seed always gives
// the same map.

/** Mulberry32: the generator behind every random choice in the simulation. */
export class Mulberry32 {
  constructor(seed) {
    this.state = seed >>> 0;
  }

  nextU32() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  /** Uniform integer in [lo, hi). */
  range(lo, hi) {
    return lo + (this.nextU32() % (hi - lo));
  }

  /** A generator at the same point in its sequence. */
  clone() {
    const copy = new Mulberry32(0);
    copy.state = this.state;
    return copy;
  }
}

const MODULUS = 2147483647;
const MULTIPLIER = 16807;

/** Park-Miller: the plain sequence, checked against its reference values. */
export class ParkMiller {
  constructor(seed) {
    let state = seed % MODULUS;
    if (state <= 0) state += MODULUS - 1;
    this.state = state;
  }

  /** Next raw value in 1 .. 2^31 - 2. */
  nextRaw() {
    this.state = (this.state * MULTIPLIER) % MODULUS;
    return this.state;
  }

  /** Uniform in [0, 1]. */
  nextFloat() {
    return (this.nextRaw() - 1) / (MODULUS - 2);
  }
}
