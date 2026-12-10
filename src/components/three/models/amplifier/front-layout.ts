import type { AmplifierParams, ChassisLayout, PanelLayout } from "./layout";

/**
 * Where the controls sit on each style's front (and on the DAC's top), in metres, world space.
 * The layouts follow the hi-fi convention: input selector on the left, volume on the right,
 * meters or a display between them, small controls (power, headphone socket) in a row below.
 */
export type KnobRole = "volume" | "input" | "balance" | "selector";

export interface KnobPlacement {
  role: KnobRole;
  /** Centre of the knob's base, on the face it stands on. */
  position: readonly [number, number, number];
  facing: "front" | "top";
  radius: number;
  height: number;
  /** Direction of the pointer line in the face plane (radians, 0 = +X, π/2 = up or back). */
  pointer: number;
  /** Knurled share of the side wall (the rest is a smooth collar); 0 = smooth. */
  knurl: number;
}

export interface WindowPlacement {
  kind: "meter" | "display";
  /** Centre on the face, and size. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Needle position of a meter as a share of full scale. */
  level: number;
}

export interface DotPlacement {
  x: number;
  y: number;
  radius: number;
  lit: boolean;
}

export interface FrontControls {
  /** z of the face the front controls stand on. */
  faceZ: number;
  knobs: KnobPlacement[];
  windows: WindowPlacement[];
  leds: DotPlacement[];
  jacks: Array<{ x: number; y: number; size: "large" | "balanced" }>;
  /** Push button with a lit ring (integrated) or none. */
  power: { x: number; y: number; radius: number } | null;
  /** Bat-handle power switch and jewel pilot lamp of the valve amplifier. */
  toggle: { x: number; y: number } | null;
  pilot: { x: number; y: number } | null;
  /** Box the "detail" camera view frames. */
  focus: { center: readonly [number, number, number]; size: number };
}

/** Knobs stand a little off the face, on their shaft. */
const KNOB_GAP = 0.0012;
const DEG = Math.PI / 180;
/** Volume at about eleven o'clock, the input selector on its first position (phono). */
const VOLUME_POINTER = 118 * DEG;
const INPUT_ANGLES = [150, 120, 90, 60, 30].map((degrees) => degrees * DEG);
const LED_RADIUS = 0.0015;
/** Meter windows are a little wider than tall, like the classic VU movement. */
const METER_ASPECT = 0.54;
/** Valve amplifier front: clear space round the knobs, and half the width of the toggle or lamp with its margin. */
const TUBE_KNOB_CLEARANCE = 0.012;
const TUBE_SIDE_PART = 0.009;

function onFace(x: number, y: number, faceZ: number): readonly [number, number, number] {
  return [x, y, faceZ + KNOB_GAP];
}

/** LEDs on an arc above a knob, one per input; the first is lit. */
function ledArc(x: number, y: number, radius: number): DotPlacement[] {
  return INPUT_ANGLES.map((angle, index) => ({ x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius, radius: LED_RADIUS, lit: index === 0 }));
}

export function integratedFront(params: AmplifierParams, panel: PanelLayout): FrontControls {
  const { width, height, centerY, faceZ } = panel;
  const bottom = centerY - height / 2;
  const radius = Math.min(0.028, height * 0.205);
  const knobX = width / 2 - Math.max(0.07, radius + 0.04);
  const knobY = centerY - height * 0.02;
  const zoneHalf = knobX - radius - 0.025;
  const rowY = bottom + 0.024;
  const knobs: KnobPlacement[] = [
    { role: "volume", position: onFace(knobX, knobY, faceZ), facing: "front", radius, height: 0.024, pointer: VOLUME_POINTER, knurl: 0.55 },
  ];
  let leds: DotPlacement[];
  let power: FrontControls["power"];
  if (params.knobs >= 2) {
    knobs.push({ role: "input", position: onFace(-knobX, knobY, faceZ), facing: "front", radius, height: 0.024, pointer: INPUT_ANGLES[0], knurl: 0.55 });
    leds = ledArc(-knobX, knobY, radius + 0.0095);
    power = { x: -(zoneHalf - 0.012), y: rowY, radius: 0.0062 };
  } else {
    // Without an input knob the inputs are chosen by remote; the power button takes the knob's
    // place and its LEDs show the input.
    power = { x: -knobX, y: knobY, radius: 0.0115 };
    leds = ledArc(-knobX, knobY, 0.0115 + 0.0095);
  }
  if (params.knobs === 3) {
    knobs.push({ role: "balance", position: onFace(0, rowY, faceZ), facing: "front", radius: 0.0135, height: 0.016, pointer: Math.PI / 2, knurl: 0.5 });
  }
  const windowWidth = (zoneHalf * 2 - 0.012) / 2;
  const windowY = centerY + height * 0.1;
  const windows: WindowPlacement[] = params.meters
    ? [-1, 1].map((side, index) => ({ kind: "meter" as const, x: side * (windowWidth / 2 + 0.006), y: windowY, width: windowWidth, height: windowWidth * METER_ASPECT, level: index === 0 ? 0.62 : 0.58 }))
    : [{ kind: "display", x: 0, y: windowY, width: zoneHalf * 1.4, height: 0.022, level: 0 }];
  const right = params.meters ? windows[1].x - windowWidth / 2 : 0;
  return {
    faceZ,
    knobs,
    windows,
    leds: [...leds, { x: power.x, y: power.y + power.radius + 0.0055, radius: LED_RADIUS * 0.9, lit: true }],
    jacks: [{ x: zoneHalf - 0.012, y: rowY, size: "large" }],
    power,
    toggle: null,
    pilot: null,
    focus: { center: [(right + knobX + radius) / 2, centerY + height * 0.04, faceZ + 0.01], size: knobX + radius - right + 0.012 },
  };
}

export function tubeFront(params: AmplifierParams, panel: PanelLayout): FrontControls {
  const { width, height, centerY, faceZ } = panel;
  const radius = Math.min(0.022, height * 0.3);
  const knobX = width / 2 - 0.062;
  const knobs: KnobPlacement[] = [
    { role: "volume", position: onFace(knobX, centerY, faceZ), facing: "front", radius, height: 0.02, pointer: VOLUME_POINTER, knurl: 0.5 },
  ];
  // One knob: the input switch is a small rotary selector; two or three: full-size knobs.
  const isSmallSelector = params.knobs === 1;
  const inputRadius = isSmallSelector ? 0.0105 : radius;
  knobs.push({
    role: isSmallSelector ? "selector" : "input",
    position: onFace(-knobX, centerY, faceZ),
    facing: "front",
    radius: inputRadius,
    height: isSmallSelector ? 0.013 : 0.02,
    pointer: 135 * DEG,
    knurl: isSmallSelector ? 0 : 0.5,
  });
  if (params.knobs === 3) {
    knobs.push({ role: "balance", position: onFace(0, centerY, faceZ), facing: "front", radius: 0.012, height: 0.014, pointer: Math.PI / 2, knurl: 0.5 });
  }
  // With meters the toggle and the lamp move out next to the knobs and the two windows share
  // what is left between them (around the balance knob when there is one).
  const zoneHalf = knobX - radius - TUBE_KNOB_CLEARANCE;
  const sideX = zoneHalf - TUBE_SIDE_PART;
  const middleGap = params.knobs === 3 ? 0.018 : 0.004;
  const windowWidth = Math.min(0.07, sideX - TUBE_SIDE_PART - middleGap - 0.004);
  const windows: WindowPlacement[] = params.meters
    ? [-1, 1].map((side, index) => ({ kind: "meter" as const, x: side * (middleGap + windowWidth / 2), y: centerY, width: windowWidth, height: windowWidth * METER_ASPECT, level: index === 0 ? 0.55 : 0.5 }))
    : [];
  const spread = params.meters ? sideX : params.knobs === 3 ? 0.05 : 0.034;
  return {
    faceZ,
    knobs,
    windows,
    leds: [],
    jacks: [],
    power: null,
    toggle: { x: -spread, y: centerY },
    pilot: { x: spread, y: centerY },
    focus: { center: [knobX - 0.02, centerY + 0.01, faceZ], size: 0.09 },
  };
}

export function dacFront(params: AmplifierParams, chassis: ChassisLayout, faceZ: number): FrontControls {
  const top = chassis.bottomY + chassis.height;
  const centerY = chassis.bottomY + chassis.height * 0.5;
  const left = -chassis.width / 2;
  const dialRadius = Math.min(0.0225, chassis.width * 0.16);
  const dialZ = chassis.centerZ + chassis.depth * 0.08;
  const knobs: KnobPlacement[] = [
    { role: "volume", position: [0, top, dialZ], facing: "top", radius: dialRadius, height: 0.016, pointer: -60 * DEG, knurl: 0.68 },
  ];
  const sideX = dialRadius + (chassis.width / 2 - dialRadius) / 2;
  const smallZ = dialZ + dialRadius * 0.35;
  if (params.knobs >= 2) knobs.push({ role: "input", position: [-sideX, top, smallZ], facing: "top", radius: 0.0085, height: 0.009, pointer: -60 * DEG, knurl: 0.6 });
  if (params.knobs === 3) knobs.push({ role: "balance", position: [sideX, top, smallZ], facing: "top", radius: 0.0085, height: 0.009, pointer: -90 * DEG, knurl: 0.6 });
  const large = left + 0.032;
  const balanced = large + 0.026;
  const windows: WindowPlacement[] = params.meters ? [{ kind: "display", x: -left - 0.034, y: centerY, width: 0.036, height: 0.012, level: 0 }] : [];
  return {
    faceZ,
    knobs,
    windows,
    leds: [{ x: params.meters ? -left - 0.064 : -left - 0.03, y: centerY, radius: 0.0012, lit: true }],
    jacks: [
      { x: large, y: centerY, size: "large" },
      { x: balanced, y: centerY, size: "balanced" },
    ],
    power: null,
    toggle: null,
    pilot: null,
    // The knurled dial is the detail shot: framed with the case edge in front of it.
    focus: { center: [0, top + 0.004, dialZ + dialRadius * 0.5], size: dialRadius * 4 },
  };
}
