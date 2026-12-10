/**
 * The seasonal effect layer: one canvas over the page, drawn the way the store draws its products,
 * in hairline strokes of one ink. Snow falls as drafting marks (six-spoked flakes, crosses, rings),
 * hoa mai drift down as outlined petals and five-petal flowers, confetti tumbles as short strokes,
 * zigzags and rings, hearts rise in outline, bats flit in a few strokes, price tags fall in
 * hairline, and paper lanterns (round ones, tall ones and the star lantern of Tết Trung Thu) hang
 * in strands below the header, in the page's side margins only, and sway.
 *
 * Budget (src/domain/seasons/effects.ts): at most EFFECT_DPR_CAP device pixels per CSS pixel and
 * particleCount shapes (lanternStrands for lanterns), each a few strokes, so a frame costs well
 * under a millisecond. It draws at most 30 frames a second, and sits out a moment after every tap,
 * click or key press, so the frame that answers the visitor never waits for it. The loop
 * stops while the tab is hidden, the lanterns' loop rests once they have faded out below the
 * first screen, and `still` draws once and never animates. The layer never takes a pointer
 * (`pointer-events: none` on the canvas) and draws nothing above the anchor's lower edge, so the
 * header and the bar above it stay clear.
 *
 * This module is a chunk of its own: season-canvas.tsx imports it after the page has loaded and
 * gone idle, and only while a season with an effect shows.
 */
import {
  effectPixelRatio,
  LANTERN_LINK,
  type LanternStrand,
  type LanternVariant,
  lanternStrands,
  particleCount,
  STRAND_SWING,
  strandHeight,
} from "@/domain/seasons/effects";
import type { EffectKind, Intensity } from "@/domain/seasons/kinds";

export type DrawnEffect = Exclude<EffectKind, "none">;

export interface EffectOptions {
  kind: DrawnEffect;
  intensity: Intensity;
  /** The colour of every stroke. */
  ink: string;
  /** Draw once and hold still (reduced motion). Only effects in STILL_EFFECTS are asked to. */
  still: boolean;
  /** The element the layer starts below (the sticky header), if any. */
  anchor: Element | null;
  /** Lanterns fade out as the page scrolls past its first screen (true unless set false). */
  fadeOnScroll?: boolean;
  /**
   * How far in from either side of the layer the page's column starts, in CSS pixels: lanterns
   * hang only outside it. Read again whenever the layer changes size; an eighth of its width when
   * omitted.
   */
  inset?: () => number;
}

export interface EffectHandle {
  stop(): void;
}

/** One shape. Fields mean what each kind's `step` makes of them. */
interface Mote {
  x: number;
  y: number;
  /** The x the sway centres on (falling kinds). */
  baseX: number;
  baseY: number;
  /** Radius or half-span, in CSS pixels. */
  size: number;
  /** 0 far .. 1 near: nearer shapes are larger, faster and darker. */
  depth: number;
  speed: number;
  phase: number;
  sway: number;
  swayRate: number;
  angle: number;
  spin: number;
  /** Tumble (petals, confetti, tags) or wingbeat (bats) phase. */
  flip: number;
  flipRate: number;
  variant: number;
  /** Strokes in the shape's own coordinates; null for shapes drawn every frame (bats). */
  path: Path2D | null;
}

/** A strand of lanterns: one pivot on the layer's top edge, swinging as a pendulum. */
interface Strand {
  x: number;
  /** The fundamental's amplitude, in radians, and its rate, in radians per second. */
  swing: number;
  rate: number;
  phase: number;
  path: Path2D;
  /** A faint wash under the strokes of the lanterns' bodies. */
  wash: Path2D;
}

interface Kind {
  /** Places `mote`; `scatter` spreads the first ones over the screen instead of off its edge. */
  spawn(mote: Mote, area: Area, scatter: boolean): void;
  /** Moves `mote` on by `dt` seconds; false once it has left the screen. */
  step(mote: Mote, dt: number, time: number, area: Area): boolean;
  /** Opacity for the shape where it is (1 when omitted). */
  fade?(mote: Mote, area: Area): number;
  /** Strokes drawn every frame, for shapes that change shape (bats). */
  draw?(context: CanvasRenderingContext2D, mote: Mote): void;
  /** Horizontal squash for a tumbling shape, -1..1 (1 when omitted). */
  squash?(mote: Mote): number;
}

interface Area {
  width: number;
  height: number;
}

const TAU = Math.PI * 2;
/** Every stroke, in CSS pixels: the store's rule width. */
const LINE_WIDTH = 1;
/** Sideways drift of falling shapes, in CSS pixels per second. */
const WIND = 5;
/** Longest frame step: a tab that wakes up does not throw everything across the screen. */
const MAX_STEP = 0.05;
/** Shortest time between two drawn frames: slow shapes look the same at 30 fps, at half the cost. */
const FRAME_MS = 1000 / 30;
/** How long the layer sits out after a tap, click or key press: the page's answer paints first. */
const INPUT_QUIET_MS = 300;
/** The page's column when the caller does not say where it is: an eighth of the layer in from each side. */
const DEFAULT_INSET = 1 / 8;

function between(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function newMote(): Mote {
  return {
    x: 0,
    y: 0,
    baseX: 0,
    baseY: 0,
    size: 0,
    depth: 0,
    speed: 0,
    phase: 0,
    sway: 0,
    swayRate: 0,
    angle: 0,
    spin: 0,
    flip: 0,
    flipRate: 0,
    variant: 0,
    path: null,
  };
}

/* Shapes, in their own coordinates around (0, 0). */

function dot(path: Path2D, x: number, y: number, radius: number) {
  path.moveTo(x + radius, y);
  path.arc(x, y, radius, 0, TAU);
}

/** Six spokes; the larger flakes branch at three fifths of the way out. */
function flake(radius: number): Path2D {
  const path = new Path2D();
  for (let spoke = 0; spoke < 6; spoke++) {
    const angle = (spoke * Math.PI) / 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    path.moveTo(0, 0);
    path.lineTo(cos * radius, sin * radius);
    if (radius > 4.5) {
      const bx = cos * radius * 0.58;
      const by = sin * radius * 0.58;
      const length = radius * 0.34;
      for (let side = -1; side <= 1; side += 2) {
        const branch = angle + side * 0.75;
        path.moveTo(bx, by);
        path.lineTo(bx + Math.cos(branch) * length, by + Math.sin(branch) * length);
      }
    }
  }
  return path;
}

function cross(radius: number): Path2D {
  const path = new Path2D();
  path.moveTo(-radius, 0);
  path.lineTo(radius, 0);
  path.moveTo(0, -radius);
  path.lineTo(0, radius);
  return path;
}

function ring(radius: number): Path2D {
  const path = new Path2D();
  dot(path, 0, 0, radius);
  return path;
}

/** A rounded petal from its base at (0, baseY) to its tip `length` away, turned by `angle`. */
function addPetal(path: Path2D, length: number, angle: number, baseY = 0) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Rotate (x, y) by `angle` about the base.
  const at = (x: number, y: number): [number, number] => [x * cos - y * sin, baseY + x * sin + y * cos];
  const width = length * 0.5;
  path.moveTo(...at(0, 0));
  path.bezierCurveTo(...at(-width * 0.9, -length * 0.25), ...at(-width * 0.95, -length * 0.95), ...at(0, -length));
  path.bezierCurveTo(...at(width * 0.95, -length * 0.95), ...at(width * 0.9, -length * 0.25), ...at(0, 0));
}

/** One loose petal, centred, with its middle vein. */
function petal(radius: number): Path2D {
  const path = new Path2D();
  addPetal(path, radius * 2, 0, radius);
  path.moveTo(0, radius * 0.76);
  path.lineTo(0, -radius * 0.24);
  return path;
}

/** Hoa mai: five petals around a ring, and stamens with their anthers. */
function blossom(radius: number): Path2D {
  const path = new Path2D();
  for (let index = 0; index < 5; index++) addPetal(path, radius, (index * TAU) / 5);
  dot(path, 0, 0, radius * 0.14);
  for (let index = 0; index < 5; index++) {
    const angle = ((index + 0.5) * TAU) / 5;
    const x = Math.sin(angle) * radius * 0.42;
    const y = -Math.cos(angle) * radius * 0.42;
    path.moveTo(Math.sin(angle) * radius * 0.14, -Math.cos(angle) * radius * 0.14);
    path.lineTo(x, y);
    dot(path, x, y, Math.max(0.6, radius * 0.06));
  }
  return path;
}

function dash(length: number): Path2D {
  const path = new Path2D();
  path.moveTo(-length / 2, 0);
  path.lineTo(length / 2, 0);
  return path;
}

/** The drafting break mark: a short zigzag. */
function zigzag(length: number): Path2D {
  const path = new Path2D();
  const step = length / 4;
  path.moveTo(-length / 2, 0);
  for (let index = 1; index <= 4; index++) path.lineTo(-length / 2 + step * index, index % 2 === 1 ? -step * 0.8 : 0);
  return path;
}

function addHeart(path: Path2D, radius: number) {
  path.moveTo(0, radius * 0.9);
  path.bezierCurveTo(-radius * 1.3, radius * 0.02, -radius * 0.82, -radius * 1.12, 0, -radius * 0.38);
  path.bezierCurveTo(radius * 0.82, -radius * 1.12, radius * 1.3, radius * 0.02, 0, radius * 0.9);
}

function heart(radius: number, inner: boolean): Path2D {
  const path = new Path2D();
  addHeart(path, radius);
  if (inner) addHeart(path, radius * 0.58);
  return path;
}

/** A swing tag with its eyelet, its string and a % drawn on it. */
function tag(width: number): Path2D {
  const path = new Path2D();
  const half = width / 2;
  const height = width * 0.56;
  const point = height / 2;
  path.moveTo(-half, -point);
  path.lineTo(half - point, -point);
  path.lineTo(half, 0);
  path.lineTo(half - point, point);
  path.lineTo(-half, point);
  path.closePath();
  dot(path, half - point * 1.05, 0, Math.max(1, height * 0.1));
  path.moveTo(half - point * 1.05 + height * 0.1, 0);
  path.bezierCurveTo(half + width * 0.2, -height * 0.4, half + width * 0.3, height * 0.5, half + width * 0.55, height * 0.15);
  // The %: a slash between two small rings.
  path.moveTo(-half * 0.62, point * 0.55);
  path.lineTo(-half * 0.08, -point * 0.55);
  dot(path, -half * 0.56, -point * 0.32, height * 0.09);
  dot(path, -half * 0.14, point * 0.32, height * 0.09);
  return path;
}

/**
 * One lantern with its top at `top` on the cord: a round paper lantern with its ribs (variant 0),
 * a star lantern, đèn ông sao (variant 1), or a tall one (variant 2). The last of a strand ends in
 * a tassel, and a star there also trails two paper streamers. Each body gets a wash, a faint fill,
 * as if lit. Returns where the cord goes on below it. The measures are LANTERN_SHAPES's.
 */
function addLantern(path: Path2D, wash: Path2D, size: number, top: number, variant: LanternVariant, last: boolean): number {
  let bottom: number;
  if (variant === 1) {
    const outer = size * 0.56;
    const inner = outer * 0.44;
    const cy = top + outer;
    const points: Array<[number, number]> = [];
    for (let index = 0; index < 10; index++) {
      const angle = -Math.PI / 2 + (index * Math.PI) / 5;
      const radius = index % 2 === 0 ? outer : inner;
      points.push([Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
    }
    for (const shape of [path, wash]) {
      shape.moveTo(...points[0]);
      for (const point of points.slice(1)) shape.lineTo(...point);
      shape.closePath();
    }
    for (let index = 0; index < 10; index += 2) {
      path.moveTo(0, cy);
      path.lineTo(...points[index]);
    }
    if (last) {
      // Paper streamers from the two lower points.
      for (const index of [4, 6]) {
        const [x, y] = points[index];
        const side = Math.sign(x);
        path.moveTo(x, y);
        path.bezierCurveTo(x + side * size * 0.12, y + size * 0.2, x - side * size * 0.1, y + size * 0.36, x + side * size * 0.04, y + size * 0.55);
      }
    }
    bottom = cy + inner;
  } else {
    const cap = size * 0.09;
    const capWidth = size * (variant === 2 ? 0.66 : 0.42);
    const bodyWidth = size * (variant === 2 ? 0.7 : 1);
    const bodyHeight = size * (variant === 2 ? 1.05 : 0.84);
    const body = top + cap;
    const cy = body + bodyHeight / 2;
    path.rect(-capWidth / 2, top, capWidth, cap);
    if (variant === 2) {
      path.roundRect(-bodyWidth / 2, body, bodyWidth, bodyHeight, size * 0.12);
      wash.roundRect(-bodyWidth / 2, body, bodyWidth, bodyHeight, size * 0.12);
      for (let rib = 1; rib <= 3; rib++) {
        const y = body + (bodyHeight * rib) / 4;
        path.moveTo(-bodyWidth / 2, y);
        path.lineTo(bodyWidth / 2, y);
      }
    } else {
      // An arc joins the point before it unless a new subpath starts at its own start.
      path.moveTo(bodyWidth / 2, cy);
      path.ellipse(0, cy, bodyWidth / 2, bodyHeight / 2, 0, 0, TAU);
      wash.moveTo(bodyWidth / 2, cy);
      wash.ellipse(0, cy, bodyWidth / 2, bodyHeight / 2, 0, 0, TAU);
      path.moveTo(bodyWidth * 0.24, cy);
      path.ellipse(0, cy, bodyWidth * 0.24, bodyHeight / 2, 0, 0, TAU);
      path.moveTo(0, cy - bodyHeight / 2);
      path.lineTo(0, cy + bodyHeight / 2);
    }
    path.rect(-capWidth / 2, body + bodyHeight, capWidth, cap);
    bottom = body + bodyHeight + cap;
  }
  if (last) {
    // The tassel.
    for (const x of [-0.07, 0, 0.07]) {
      path.moveTo(0, bottom);
      path.lineTo(size * x, bottom + size * (x === 0 ? 0.58 : 0.5));
    }
  }
  return bottom;
}

/** A whole strand around its pivot at (0, 0): the cord, then each lantern and the cord between. */
function strandShape(strand: LanternStrand): { path: Path2D; wash: Path2D } {
  const path = new Path2D();
  const wash = new Path2D();
  let y = strand.drop;
  path.moveTo(0, 0);
  path.lineTo(0, y);
  strand.lanterns.forEach((variant, index) => {
    const last = index === strand.lanterns.length - 1;
    y = addLantern(path, wash, strand.size, y, variant, last);
    if (last) return;
    path.moveTo(0, y);
    y += strand.size * LANTERN_LINK;
    path.lineTo(0, y);
  });
  return { path, wash };
}

/* Kinds. */

/** Shared by the shapes that fall from above the layer. */
function spawnFalling(mote: Mote, area: Area, scatter: boolean) {
  mote.depth = Math.random();
  mote.baseX = between(-0.08, 1) * area.width;
  mote.y = scatter ? between(-0.05, 1) * area.height : -between(12, 80);
  mote.phase = between(0, TAU);
  mote.angle = between(0, TAU);
}

function fallStep(mote: Mote, dt: number, time: number, area: Area): boolean {
  mote.y += mote.speed * dt;
  mote.baseX += WIND * (0.4 + mote.depth) * dt;
  mote.x = mote.baseX + Math.sin(time * mote.swayRate + mote.phase) * mote.sway;
  mote.angle += mote.spin * dt;
  mote.flip += mote.flipRate * dt;
  return mote.y < area.height + mote.size * 3 && mote.x < area.width + 40;
}

/** The shapes that move about the layer; lanterns hang instead (see Strand). */
const KINDS: Record<Exclude<DrawnEffect, "lanterns">, Kind> = {
  snow: {
    spawn(mote, area, scatter) {
      spawnFalling(mote, area, scatter);
      const pick = Math.random();
      mote.variant = pick < 0.55 ? 0 : pick < 0.8 ? 1 : 2;
      mote.size = mote.variant === 0 ? 4.5 + mote.depth * 5.5 : mote.variant === 1 ? 2.5 + mote.depth * 2.5 : 1.4 + mote.depth * 1.1;
      mote.speed = 16 + mote.depth * 30;
      mote.sway = between(6, 18);
      mote.swayRate = between(0.4, 0.9);
      mote.spin = between(-0.35, 0.35);
      mote.path = mote.variant === 0 ? flake(mote.size) : mote.variant === 1 ? cross(mote.size) : ring(mote.size);
    },
    step: fallStep,
  },
  blossoms: {
    spawn(mote, area, scatter) {
      spawnFalling(mote, area, scatter);
      mote.variant = Math.random() < 0.28 ? 0 : 1;
      mote.size = mote.variant === 0 ? 8 + mote.depth * 6 : 5 + mote.depth * 4;
      mote.speed = 13 + mote.depth * 22;
      mote.sway = between(14, 38);
      mote.swayRate = between(0.45, 1);
      mote.spin = between(-0.6, 0.6);
      mote.flip = between(0, TAU);
      mote.flipRate = mote.variant === 0 ? between(0.4, 0.9) : between(1.2, 2.6);
      mote.path = mote.variant === 0 ? blossom(mote.size) : petal(mote.size);
    },
    step: fallStep,
    squash: (mote) => Math.cos(mote.flip),
  },
  confetti: {
    spawn(mote, area, scatter) {
      spawnFalling(mote, area, scatter);
      const pick = Math.random();
      mote.variant = pick < 0.5 ? 0 : pick < 0.75 ? 1 : 2;
      mote.size = 5.5 + mote.depth * 4.5;
      mote.speed = 26 + mote.depth * 42;
      mote.sway = between(4, 12);
      mote.swayRate = between(1, 2);
      mote.spin = between(1, 3) * (Math.random() < 0.5 ? -1 : 1);
      mote.flip = between(0, TAU);
      mote.flipRate = between(3, 6);
      mote.path = mote.variant === 0 ? dash(mote.size * 2) : mote.variant === 1 ? zigzag(mote.size * 2) : ring(mote.size * 0.55);
    },
    step: fallStep,
    squash: (mote) => Math.cos(mote.flip),
  },
  hearts: {
    spawn(mote, area, scatter) {
      mote.depth = Math.random();
      mote.size = 6 + mote.depth * 6;
      mote.baseX = between(0.02, 0.98) * area.width;
      mote.y = scatter ? between(0.15, 1) * area.height : area.height + mote.size * 2 + between(0, 80);
      mote.speed = 12 + mote.depth * 16;
      mote.sway = between(8, 22);
      mote.swayRate = between(0.35, 0.75);
      mote.phase = between(0, TAU);
      mote.variant = Math.random() < 0.25 ? 1 : 0;
      mote.path = heart(mote.size, mote.variant === 1);
    },
    step(mote, dt, time) {
      mote.y -= mote.speed * dt;
      mote.x = mote.baseX + Math.sin(time * mote.swayRate + mote.phase) * mote.sway;
      mote.angle = Math.sin(time * 0.7 + mote.phase) * 0.18;
      return mote.y > -mote.size * 3;
    },
    // In from the foot of the screen, out over its top third.
    fade: (mote, area) => Math.min(smoothstep(area.height, area.height * 0.86, mote.y), smoothstep(0, area.height * 0.32, mote.y)),
  },
  bats: {
    spawn(mote, area, scatter) {
      mote.depth = Math.random();
      mote.size = 13 + mote.depth * 11;
      mote.variant = Math.random() < 0.5 ? -1 : 1;
      mote.speed = 26 + mote.depth * 34;
      const offscreen = mote.size * 2 + between(0, 240);
      mote.x = scatter ? between(0, 1) * area.width : mote.variant > 0 ? -offscreen : area.width + offscreen;
      mote.baseY = between(0.14, 0.78) * area.height;
      mote.sway = between(10, 26);
      mote.swayRate = between(0.6, 1.3);
      mote.phase = between(0, TAU);
      mote.flip = between(0, TAU);
      mote.flipRate = between(6.5, 9.5);
      mote.path = null;
    },
    step(mote, dt, time, area) {
      mote.x += mote.variant * mote.speed * dt;
      mote.y = mote.baseY + Math.sin(time * mote.swayRate + mote.phase) * mote.sway + Math.sin(time * 2.3 * mote.swayRate + mote.phase * 1.7) * 6;
      mote.angle = Math.sin(time * mote.swayRate * 1.4 + mote.phase) * 0.14;
      mote.flip += mote.flipRate * dt;
      const margin = mote.size * 2 + 260;
      return mote.x > -margin && mote.x < area.width + margin;
    },
    draw(context, mote) {
      const size = mote.size;
      const beat = Math.sin(mote.flip);
      context.beginPath();
      context.ellipse(0, 0, size * 0.08, size * 0.15, 0, 0, TAU);
      for (let side = -1; side <= 1; side += 2) {
        const tipY = -size * 0.42 * beat;
        const elbowY = -size * 0.22 * beat - size * 0.05;
        context.moveTo(side * size * 0.08, -size * 0.05);
        context.lineTo(side * size * 0.4, elbowY);
        context.lineTo(side * size * 0.78, tipY);
        context.quadraticCurveTo(side * size * 0.62, tipY * 0.4 + size * 0.12, side * size * 0.52, size * 0.1);
        context.quadraticCurveTo(side * size * 0.38, size * 0.02, side * size * 0.27, size * 0.15);
        context.quadraticCurveTo(side * size * 0.16, size * 0.06, side * size * 0.07, size * 0.08);
        // An ear.
        context.moveTo(side * size * 0.03, -size * 0.13);
        context.lineTo(side * size * 0.08, -size * 0.25);
        context.lineTo(side * size * 0.07, -size * 0.11);
      }
      context.stroke();
    },
  },
  tags: {
    spawn(mote, area, scatter) {
      spawnFalling(mote, area, scatter);
      mote.size = 16 + mote.depth * 10;
      mote.speed = 14 + mote.depth * 18;
      mote.sway = between(8, 20);
      mote.swayRate = between(0.4, 0.8);
      mote.spin = 0;
      mote.flip = between(0, TAU);
      mote.flipRate = between(0.6, 1.4);
      mote.path = tag(mote.size);
    },
    step(mote, dt, time, area) {
      const inside = fallStep(mote, dt, time, area);
      mote.angle = Math.sin(time * mote.swayRate * 1.3 + mote.phase) * 0.55 + mote.phase;
      return inside;
    },
    squash: (mote) => 0.55 + 0.45 * Math.cos(mote.flip),
  },
};

/** How strongly the lanterns show: in full at the top of the page, gone half a screen down. */
function scrollFade(area: Area): number {
  return 1 - smoothstep(0, area.height * 0.5, window.scrollY);
}

/** Lanterns are near shapes: as dark as the nearest that fall. */
const LANTERN_ALPHA = 0.85;

/** Opacity of a moving shape `depth` deep (0 far .. 1 near). */
function depthAlpha(depth: number): number {
  return 0.4 + depth * 0.5;
}

function hang(strand: LanternStrand): Strand {
  const { path, wash } = strandShape(strand);
  return {
    x: strand.x,
    // With its overtone, a quarter as wide, the swing never passes STRAND_SWING, the most
    // lanternStrands keeps clear of the page's column.
    swing: STRAND_SWING * between(0.5, 0.8),
    // A longer strand swings slower, as a pendulum does.
    rate: between(0.9, 1.2) * Math.sqrt(80 / Math.max(80, strandHeight(strand))),
    phase: between(0, TAU),
    path,
    wash,
  };
}

function swingAngle(strand: Strand, time: number): number {
  const angle = time * strand.rate + strand.phase;
  return Math.sin(angle) * strand.swing + Math.sin(angle * 1.7 + strand.phase * 0.3) * strand.swing * 0.25;
}

/**
 * Starts `options.kind` on `canvas`, which must already have its size from CSS (a fixed layer
 * over the viewport). Returns the way to stop it; stopping clears the canvas.
 */
export function startEffect(canvas: HTMLCanvasElement, options: EffectOptions): EffectHandle {
  const context = canvas.getContext("2d");
  if (!context) return { stop: () => undefined };

  // Null for lanterns, which hang in strands instead of moving about.
  const kind = options.kind === "lanterns" ? null : KINDS[options.kind];
  const fadesOnScroll = kind === null && options.fadeOnScroll !== false;
  const hangingFade = (area: Area) => (fadesOnScroll ? scrollFade(area) : 1);
  const area: Area = { width: 1, height: 1 };
  const motes: Mote[] = [];
  const strands: Strand[] = [];
  let ratio = 1;
  let frame = 0;
  let last = 0;
  let time = between(0, 100);
  let resting = false;
  let stopped = false;
  let quietTimer = 0;

  /** The anchor's lower edge in the viewport: nothing draws above it. */
  const layerTop = () => {
    if (!options.anchor) return 0;
    return Math.max(0, Math.min(area.height, options.anchor.getBoundingClientRect().bottom));
  };

  const drawStrands = (top: number, fade: number) => {
    for (const strand of strands) {
      const angle = options.still ? 0 : swingAngle(strand, time);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      context.setTransform(ratio * cos, ratio * sin, -ratio * sin, ratio * cos, ratio * strand.x, ratio * top);
      context.globalAlpha = LANTERN_ALPHA * 0.12 * fade;
      context.fill(strand.wash);
      context.globalAlpha = LANTERN_ALPHA * fade;
      context.stroke(strand.path);
    }
  };

  const drawMotes = (moving: Kind) => {
    for (const mote of motes) {
      const alpha = depthAlpha(mote.depth) * (moving.fade?.(mote, area) ?? 1);
      if (alpha <= 0.01) continue;
      const cos = Math.cos(mote.angle);
      const sin = Math.sin(mote.angle);
      const squash = moving.squash?.(mote) ?? 1;
      // Never fully edge-on: a petal seen side-on still shows its line.
      const sx = Math.sign(squash || 1) * Math.max(0.16, Math.abs(squash));
      context.setTransform(ratio * cos * sx, ratio * sin * sx, -ratio * sin, ratio * cos, ratio * mote.x, ratio * mote.y);
      context.globalAlpha = alpha;
      if (moving.draw) moving.draw(context, mote);
      else if (mote.path) context.stroke(mote.path);
    }
  };

  const draw = () => {
    const top = layerTop();
    const fade = hangingFade(area);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (fade <= 0) return false;
    context.save();
    context.beginPath();
    context.rect(0, top * ratio, canvas.width, canvas.height - top * ratio);
    context.clip();
    context.strokeStyle = options.ink;
    context.fillStyle = options.ink;
    context.lineWidth = LINE_WIDTH;
    context.lineCap = "round";
    context.lineJoin = "round";
    if (kind === null) drawStrands(top, fade);
    else drawMotes(kind);
    context.restore();
    return true;
  };

  const tick = (now: number) => {
    if (last !== 0 && now - last < FRAME_MS - 1) {
      frame = window.requestAnimationFrame(tick);
      return;
    }
    frame = 0;
    const dt = last === 0 ? 0 : Math.min(MAX_STEP, (now - last) / 1000);
    last = now;
    time += dt;
    if (kind !== null) {
      for (const mote of motes) {
        if (!kind.step(mote, dt, time, area)) kind.spawn(mote, area, false);
      }
    }
    const drew = draw();
    // Lanterns faded out below the first screen: rest until the page scrolls back up.
    if (!drew && fadesOnScroll) {
      resting = true;
      return;
    }
    frame = window.requestAnimationFrame(tick);
  };

  const run = () => {
    if (stopped || options.still || frame !== 0 || document.hidden) return;
    resting = false;
    last = 0;
    frame = window.requestAnimationFrame(tick);
  };

  const pause = () => {
    if (frame !== 0) window.cancelAnimationFrame(frame);
    frame = 0;
  };

  const populate = () => {
    if (kind === null) {
      const inset = options.inset?.() ?? area.width * DEFAULT_INSET;
      strands.length = 0;
      for (const strand of lanternStrands(options.intensity, area.width, inset)) strands.push(hang(strand));
      return;
    }
    const count = particleCount(options.kind, options.intensity, area.width, area.height);
    while (motes.length > count) motes.pop();
    while (motes.length < count) motes.push(newMote());
    for (const mote of motes) {
      // A mote that has never been placed has no size yet.
      if (mote.size === 0) {
        kind.spawn(mote, area, true);
        kind.step(mote, 0, time, area);
      }
    }
  };

  const resize = () => {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    ratio = effectPixelRatio(window.devicePixelRatio);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const resized = Math.abs(width - area.width) > 1 || Math.abs(height - area.height) > 1;
    area.width = width;
    area.height = height;
    if (resized || (motes.length === 0 && strands.length === 0)) populate();
    if (options.still) draw();
    else run();
  };

  const onVisibility = () => {
    if (document.hidden) pause();
    else run();
  };

  // A tap, click or key press: stop drawing until the page has answered it.
  const onInput = () => {
    if (stopped || options.still) return;
    const wasRunning = frame !== 0;
    pause();
    window.clearTimeout(quietTimer);
    if (wasRunning || quietTimer !== 0) {
      quietTimer = window.setTimeout(() => {
        quietTimer = 0;
        run();
      }, INPUT_QUIET_MS);
    }
  };

  let scrollFrame = 0;
  const onScroll = () => {
    if (scrollFrame !== 0) return;
    scrollFrame = window.requestAnimationFrame(() => {
      scrollFrame = 0;
      if (options.still) draw();
      else if (resting && hangingFade(area) > 0) run();
    });
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  document.addEventListener("visibilitychange", onVisibility);
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, onInput, { capture: true, passive: true });
  if (fadesOnScroll) window.addEventListener("scroll", onScroll, { passive: true });
  resize();

  return {
    stop() {
      stopped = true;
      pause();
      if (scrollFrame !== 0) window.cancelAnimationFrame(scrollFrame);
      window.clearTimeout(quietTimer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      for (const type of ["pointerdown", "keydown"]) window.removeEventListener(type, onInput, { capture: true });
      window.removeEventListener("scroll", onScroll);
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
