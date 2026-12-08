/**
 * Seeded pseudo-random numbers for the seed script.
 *
 * The seed never calls Math.random: every random choice comes from a stream created here, so the same
 * label always produces the same sequence and two seed runs build the same catalog, people and orders.
 * `fork` derives an independent stream from a label, which keeps one concern (order dates, say) from
 * shifting the numbers another concern (line items) receives when its own logic changes.
 */
export interface Rng {
  /** Float in [0, 1). */
  next(): number;
  /** Float in [min, max). */
  float(min: number, max: number): number;
  /** Integer in [min, max], both ends included. */
  int(min: number, max: number): number;
  /** True with the given probability (0 to 1). */
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
  /** Pick one item with probability proportional to its weight. Items with a weight of 0 are never picked. */
  weighted<T>(items: readonly T[], weightOf: (item: T) => number): T;
  /** A shuffled copy; the input is left untouched. */
  shuffle<T>(items: readonly T[]): T[];
  /** Independent stream identified by this stream's seed plus a label. */
  fork(label: string): Rng;
}

const UINT32_RANGE = 4294967296;

/** xmur3 string hash: turns a seed label into a sequence of well-mixed 32-bit integers. */
function createSeedHasher(seed: string): () => number {
  let hash = 1779033703 ^ seed.length;
  for (let index = 0; index < seed.length; index += 1) {
    hash = Math.imul(hash ^ seed.charCodeAt(index), 3432918353);
    hash = (hash << 13) | (hash >>> 19);
  }
  return () => {
    hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
    hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
    hash ^= hash >>> 16;
    return hash >>> 0;
  };
}

/** sfc32 generator: small, fast and statistically sound for demo data. */
function createGenerator(seed: string): () => number {
  const nextSeed = createSeedHasher(seed);
  let a = nextSeed();
  let b = nextSeed();
  let c = nextSeed();
  let d = nextSeed();
  return () => {
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    const sum = (a + b + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = ((c << 21) | (c >>> 11)) + sum;
    c |= 0;
    return (sum >>> 0) / UINT32_RANGE;
  };
}

export function createRng(seed: string): Rng {
  const next = createGenerator(seed);

  function int(min: number, max: number): number {
    return min + Math.floor(next() * (max - min + 1));
  }

  function pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error(`Seed stream "${seed}" cannot pick from an empty list`);
    return items[int(0, items.length - 1)];
  }

  function weighted<T>(items: readonly T[], weightOf: (item: T) => number): T {
    const weights = items.map(weightOf);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    if (total <= 0) throw new Error(`Seed stream "${seed}" has no item with a positive weight to choose from`);
    let remaining = next() * total;
    for (let index = 0; index < items.length; index += 1) {
      remaining -= weights[index];
      if (remaining < 0) return items[index];
    }
    // Floating-point rounding can leave a sliver past the last weight: fall back to the last weighted item.
    return items[weights.findLastIndex((weight) => weight > 0)];
  }

  function shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const swapIndex = int(0, index);
      [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
    }
    return copy;
  }

  return {
    next,
    float: (min, max) => min + next() * (max - min),
    int,
    chance: (probability) => next() < probability,
    pick,
    weighted,
    shuffle,
    fork: (label) => createRng(`${seed}/${label}`),
  };
}
