/**
 * The effect layer's budget, kept here so the engine (a lazy client chunk) and the tests share it.
 * Every effect draws on one canvas, at no more than EFFECT_DPR_CAP device pixels per CSS pixel,
 * with a number of shapes that follows the intensity and the size of the screen and never passes
 * MAX_PARTICLES: a phone draws a third of what a desktop does.
 */
import type { EffectKind, Intensity } from "./kinds";

/** Device pixels per CSS pixel at most: hairlines stay crisp, a 3× phone does not pay for 9× pixels. */
export const EFFECT_DPR_CAP = 2;

/** Shapes on a 1440 × 900 screen. */
export const PARTICLE_BUDGET: Readonly<Record<Intensity, number>> = { subtle: 14, lively: 26, festive: 42 };

export const MIN_PARTICLES = 4;
export const MAX_PARTICLES = 60;

const REFERENCE_AREA = 1440 * 900;

/** Larger or busier shapes come fewer at a time. Lanterns hang in strands instead (lanternStrands). */
const KIND_WEIGHT: Readonly<Record<Exclude<EffectKind, "lanterns" | "none">, number>> = {
  blossoms: 1,
  snow: 1.2,
  confetti: 1.1,
  hearts: 0.8,
  bats: 0.35,
  tags: 0.5,
};

/**
 * How many shapes `kind` draws at `intensity` on a `width` × `height` screen (CSS pixels): none for
 * "none", and none for lanterns, which do not move freely but hang where lanternStrands puts them.
 */
export function particleCount(kind: EffectKind, intensity: Intensity, width: number, height: number): number {
  if (kind === "none" || kind === "lanterns" || width <= 0 || height <= 0) return 0;
  // The square root keeps a phone from looking empty while a large screen stays calm.
  const scale = Math.sqrt((width * height) / REFERENCE_AREA);
  const count = Math.round(PARTICLE_BUDGET[intensity] * KIND_WEIGHT[kind] * scale);
  return Math.min(MAX_PARTICLES, Math.max(MIN_PARTICLES, count));
}

/** A lantern: 0 a round paper lantern, 1 the star lantern (đèn ông sao), 2 a tall one. */
export type LanternVariant = 0 | 1 | 2;

/**
 * Each lantern's measures as the engine draws it, in multiples of its size (the round lantern's
 * width): the half-width it takes either side of its cord; its body, from the top of its cap (the
 * star's top point) to the bottom of its lower cap (the star's lower inner corner), where the cord
 * goes on to the next; and the tail under the last of a strand (the tassel, the star's streamers).
 */
export const LANTERN_SHAPES: Readonly<Record<LanternVariant, { halfWidth: number; body: number; tail: number }>> = {
  0: { halfWidth: 0.5, body: 1.02, tail: 0.58 },
  1: { halfWidth: 0.54, body: 0.81, tail: 0.76 },
  2: { halfWidth: 0.35, body: 1.23, tail: 0.58 },
};

/** The cord between two lanterns of a strand, in multiples of their size. */
export const LANTERN_LINK = 0.36;

/** A lantern's size in CSS pixels: never larger, and none at all rather than smaller. */
export const LANTERN_SIZE = { min: 12, max: 30 } as const;

/** The widest a strand swings either way, in radians (about three degrees). */
export const STRAND_SWING = 0.05;

/** CSS pixels kept between a strand, swung as far as it goes, and the page's column or the screen's edge. */
export const STRAND_CLEARANCE = 2;

/** Lanterns down a strand at each intensity. */
const STRAND_LENGTH: Readonly<Record<Intensity, number>> = { subtle: 1, lively: 2, festive: 3 };

/** A margin holds one strand per this many CSS pixels, and never more than three. */
const STRAND_SLOT = 80;
const MAX_STRANDS_PER_SIDE = 3;

/**
 * Strands by their place, the left margin's from the screen's edge in, then the right margin's
 * from the column out: lanterns top to bottom (a strand of n takes the last n, so the star mostly
 * ends one) and the cord above the first, in multiples of the size. No two neighbours alike.
 */
const STRAND_PATTERNS: readonly { lanterns: readonly LanternVariant[]; drop: number }[] = [
  { lanterns: [0, 2, 1], drop: 0.5 },
  { lanterns: [2, 1, 0], drop: 1.4 },
  { lanterns: [1, 0, 2], drop: 0.9 },
  { lanterns: [2, 0, 1], drop: 1.8 },
  { lanterns: [0, 1, 0], drop: 0.7 },
  { lanterns: [1, 2, 0], drop: 1.2 },
];

/** One strand of lanterns, hanging in a side margin of the page. */
export interface LanternStrand {
  /** Where it hangs from, in CSS pixels from the layer's left edge. */
  x: number;
  /** The cord above the first lantern, in CSS pixels. */
  drop: number;
  /** Every lantern's size on the strand, in CSS pixels. */
  size: number;
  /** Top to bottom. */
  lanterns: readonly LanternVariant[];
}

/** How far down a strand reaches, in multiples of its size. */
function strandLength(lanterns: readonly LanternVariant[], drop: number): number {
  const bodies = lanterns.reduce<number>((sum, variant) => sum + LANTERN_SHAPES[variant].body, 0);
  return drop + bodies + (lanterns.length - 1) * LANTERN_LINK + LANTERN_SHAPES[lanterns[lanterns.length - 1]].tail;
}

/** The half-width a strand sweeps, swung as far as it goes, in multiples of its size. */
function strandSpan(lanterns: readonly LanternVariant[], drop: number): number {
  const halfWidth = Math.max(...lanterns.map((variant) => LANTERN_SHAPES[variant].halfWidth));
  return halfWidth + Math.sin(STRAND_SWING) * strandLength(lanterns, drop);
}

/** How far down `strand` reaches below the layer's top edge, in CSS pixels. */
export function strandHeight(strand: LanternStrand): number {
  return strand.size * strandLength(strand.lanterns, strand.drop / strand.size);
}

/** The half-width `strand` sweeps either side of its cord, swung as far as it goes, in CSS pixels. */
export function strandReach(strand: LanternStrand): number {
  return strand.size * strandSpan(strand.lanterns, strand.drop / strand.size);
}

/**
 * The lanterns on a `width`-wide screen whose page column sits `inset` CSS pixels in from either
 * side: strands hang in those two margins only, never over the words, sized so that one swung as
 * far as it goes still keeps STRAND_CLEARANCE from the column and the screen's edge. A wide margin
 * holds up to three strands; a phone's narrow one, one strand of smaller and fewer lanterns; a
 * margin too narrow for a lantern of LANTERN_SIZE.min holds none.
 */
export function lanternStrands(intensity: Intensity, width: number, inset: number): LanternStrand[] {
  const margin = Math.min(inset, width / 2);
  if (!(width > 0) || !(margin > 0)) return [];
  const perSide = Math.min(MAX_STRANDS_PER_SIDE, Math.max(1, Math.floor(margin / STRAND_SLOT)));
  const slot = margin / perSide;
  const strands: LanternStrand[] = [];
  for (let place = 0; place < perSide * 2; place++) {
    const pattern = STRAND_PATTERNS[place % STRAND_PATTERNS.length];
    // Among three or more, every second strand is a lantern shorter.
    const wanted = Math.max(1, STRAND_LENGTH[intensity] - (perSide > 1 && place % 2 === 1 ? 1 : 0));
    for (let count = Math.min(wanted, pattern.lanterns.length); count >= 1; count--) {
      const lanterns = pattern.lanterns.slice(-count);
      const size = Math.min(LANTERN_SIZE.max, (slot / 2 - STRAND_CLEARANCE) / strandSpan(lanterns, pattern.drop));
      if (size < LANTERN_SIZE.min) continue;
      const index = place % perSide;
      const x = place < perSide ? slot * (index + 0.5) : width - margin + slot * (index + 0.5);
      strands.push({ x, drop: pattern.drop * size, size, lanterns });
      break;
    }
  }
  return strands;
}

/** The canvas's pixel ratio on a screen of `devicePixelRatio`. */
export function effectPixelRatio(devicePixelRatio: number): number {
  return Math.min(EFFECT_DPR_CAP, Math.max(1, devicePixelRatio || 1));
}

/**
 * Effects that still draw, without moving, when motion is reduced (the visitor's setting or the
 * store's): lanterns hang still. Falling and rising shapes draw nothing then, since a frozen
 * scatter of flakes reads as dirt on the screen.
 */
export const STILL_EFFECTS: readonly EffectKind[] = ["lanterns"];

/** True when `kind` draws anything, moving or still, with motion reduced or not. */
export function effectDraws(kind: EffectKind, reducedMotion: boolean): boolean {
  return kind !== "none" && (!reducedMotion || STILL_EFFECTS.includes(kind));
}
