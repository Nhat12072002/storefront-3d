/**
 * Geometry of the daily revenue chart, in CSS pixels: the value axis and its ticks, the columns,
 * which days get a label and where a day's readout goes. Pure, so the server render and the browser
 * agree.
 */
import { clamp } from "@/lib/utils";

/** The fewest cents between two ticks: a tick is never less than a whole dollar apart. */
const MIN_TICK_STEP = 100;

/** Intervals the value axis aims for: four, give or take one once rounded to clean steps. */
const TARGET_INTERVALS = 4;

/** Clean steps within one power of ten. */
const NICE_STEPS = [1, 2, 2.5, 5, 10];

/**
 * Clean ticks from zero up to the first one at or above `max`: 0 / 500 / 1,000 / 1,500. Never
 * fewer than two, so an axis is drawn even when every value is zero.
 */
export function valueTicks(max: number): number[] {
  const raw = Math.max(max, MIN_TICK_STEP) / TARGET_INTERVALS;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(MIN_TICK_STEP, (NICE_STEPS.find((nice) => raw <= nice * magnitude) ?? 10) * magnitude);
  const intervals = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: intervals + 1 }, (_, index) => index * step);
}

/** Columns stay thin: never wider than this, the rest of the slot is air. */
const MAX_COLUMN_WIDTH = 24;
/** The surface gap between two columns that would touch. */
const COLUMN_GAP = 2;
/** The data end of a column is rounded; its foot stays square on the baseline. */
const COLUMN_RADIUS = 4;
/** A day with any sales shows at least this much column. */
const MIN_COLUMN_HEIGHT = 2;

export interface ColumnLayout {
  /** Width of one day's slot. */
  slot: number;
  /** Width of a column, centred in its slot: whole pixels, so thin columns stay crisp. */
  column: number;
}

export function columnLayout(width: number, count: number): ColumnLayout {
  const slot = width / Math.max(1, count);
  return { slot, column: Math.max(1, Math.min(MAX_COLUMN_WIDTH, Math.floor(slot - COLUMN_GAP))) };
}

/** Height of a column for a value, on a plot `height` tall whose top stands for `top`. */
export function columnHeight(value: number, top: number, height: number): number {
  if (value <= 0 || top <= 0) return 0;
  return Math.max(MIN_COLUMN_HEIGHT, (value / top) * height);
}

/** A column standing on `baseline`: rounded at the top, square at the foot. */
export function columnPath(x: number, baseline: number, width: number, height: number): string {
  const radius = Math.min(COLUMN_RADIUS, width / 2, height);
  const top = baseline - height;
  return [
    `M${x} ${baseline}`,
    `V${top + radius}`,
    `A${radius} ${radius} 0 0 1 ${x + radius} ${top}`,
    `H${x + width - radius}`,
    `A${radius} ${radius} 0 0 1 ${x + width} ${top + radius}`,
    `V${baseline}`,
    "Z",
  ].join("");
}

/** Room one day label takes on the axis, its gap included ("Dec 10" in the mono label size). */
const LABEL_SPACE = 64;
/** Steps between labelled days: every day, then whole weeks once a week of labels no longer fits. */
const LABEL_STEPS = [1, 2, 3, 7, 14, 28, 42, 84];

/**
 * The days that get a label under the axis: as many as fit, a clean step apart, counted back from
 * the last day so today is always labelled. Oldest first.
 */
export function labelledDays(count: number, width: number): number[] {
  const fits = Math.max(2, Math.floor(width / LABEL_SPACE));
  const step = LABEL_STEPS.find((candidate) => Math.floor((count - 1) / candidate) + 1 <= fits) ?? count;
  const days: number[] = [];
  for (let index = count - 1; index >= 0; index -= step) days.unshift(index);
  return days;
}

/** Half a label: a label centred closer than this to an edge is aligned to the edge instead. */
export const LABEL_HALF_WIDTH = 26;

/** The readout's widest box: its `max-w-40`. Longer text wraps inside it. */
const READOUT_MAX_WIDTH = 160;
/** Room between a column and the readout beside it. */
const READOUT_GAP = 10;

export interface ReadoutPlacement {
  /** Beside the column, on its right or its left, or over it when neither side has the room. */
  side: "right" | "left" | "over";
  /** Distance from the drawing's left edge ("right", "over") or its right edge ("left"). */
  inset: number;
}

/**
 * Where the readout of the day centred at `center` goes: beside its column on the right, else on
 * the left, so it never hides the column it reads out. A drawing too narrow for either side (a
 * phone) gets it over the column, held inside the drawing, so the page never scrolls sideways.
 */
export function readoutPlacement(center: number, column: number, width: number): ReadoutPlacement {
  const offset = column / 2 + READOUT_GAP;
  if (center + offset + READOUT_MAX_WIDTH <= width) return { side: "right", inset: center + offset };
  if (center - offset - READOUT_MAX_WIDTH >= 0) return { side: "left", inset: width - (center - offset) };
  const inset = clamp(center - READOUT_MAX_WIDTH / 2, 0, Math.max(0, width - READOUT_MAX_WIDTH));
  return { side: "over", inset };
}
