import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { groupGeometries, moved, type GeometryGroups, type Triple } from "../../geometry/parts";
import { buildRectSlab } from "../../geometry/rect-loft";
import { buildKnob } from "../shared/knob-geometry";
import type { FrontControls, KnobPlacement } from "./front-layout";

/**
 * Geometry of the controls, merged per material: turned knobs with a pointer inlay, the power
 * button, headphone sockets, indicator LEDs, and the valve amplifier's toggle switch and jewel
 * lamp. Parts are built as lathes around +Y and turned to face the front where they stand on it.
 */
export type ControlGroup = "knobs" | "pointers" | "gaps" | "chrome" | "litLeds" | "jewel";

const QUARTER_TURN = Math.PI / 2;
const FACING_FRONT: Triple = [QUARTER_TURN, 0, 0];
/** Pitch of the knurl ridges, metres (fine machined knurl). */
const KNURL_PITCH = 0.0016;
const KNURL_DEPTH = 0.0003;
const POINTER_WIDTH = 0.0013;
const SOCKET_DEPTH = 0.004;
const JACKS = { large: { inner: 0.0034, outer: 0.0064 }, balanced: { inner: 0.0024, outer: 0.0049 } } as const;
const TOGGLE_TILT = (25 * Math.PI) / 180;
/**
 * Front knobs have a shallow dish turned into the face (share of the radius): a flat polished face
 * mirrors one patch of the studio and reads as a dark disc; a dish catches a ring of light.
 */
const FRONT_DISH = 0.03;

function knobChamfer(knob: KnobPlacement): number {
  return Math.min(knob.radius * 0.07, 0.0016);
}

function knobDish(knob: KnobPlacement): number {
  return knob.facing === "front" ? knob.radius * FRONT_DISH : 0;
}

function knobBody(knob: KnobPlacement): BufferGeometry {
  const ridges = knob.knurl > 0 ? Math.round((Math.PI * 2 * knob.radius) / KNURL_PITCH) : 0;
  return buildKnob({ radius: knob.radius, height: knob.height, chamfer: knobChamfer(knob), ridges, ridgeDepth: KNURL_DEPTH, knurlShare: knob.knurl, dish: knobDish(knob) });
}

/** Pointer inlay on the knob's face: a line on front knobs, a dot on the DAC's top dial. */
function knobPointer(knob: KnobPlacement): BufferGeometry {
  const rotation: Triple = [0, knob.pointer - QUARTER_TURN, 0];
  if (knob.facing === "top") {
    const dot = buildLathe(roundedDiscProfile(knob.radius * 0.07, 0.0003, 0.00012), 24);
    return moved(moved(dot, [0, knob.height - 0.0001, -knob.radius * 0.72]), [0, 0, 0], rotation);
  }
  const [from, to] = [knob.radius * 0.42, knob.radius * 0.86];
  const line = buildRectSlab({
    outline: { halfWidth: POINTER_WIDTH / 2, halfHeight: (to - from) / 2, radius: POINTER_WIDTH / 2 },
    back: -0.00015,
    front: 0.00015,
    backRadius: 0.0001,
    frontRadius: 0.0001,
  });
  // The dish is a parabola, height − dish·(1 − (r/R)²): the line sits on it at its middle and is
  // tilted to its slope there, so neither end floats or sinks.
  const middle = (from + to) / 2;
  const faceRadius = knob.radius - knobChamfer(knob);
  const dish = knobDish(knob);
  const rise = knob.height - dish * (1 - (middle / faceRadius) ** 2);
  const tilt = Math.atan((2 * dish * middle) / faceRadius ** 2);
  // Slab normal +Z turned up onto the face, its length along −Z, then swung to the pointer angle.
  return moved(moved(line, [0, rise, -middle], [tilt - QUARTER_TURN, 0, 0]), [0, 0, 0], rotation);
}

function onKnob(geometry: BufferGeometry, knob: KnobPlacement): BufferGeometry {
  return moved(geometry, knob.position, knob.facing === "front" ? FACING_FRONT : [0, 0, 0]);
}

function jackRing(size: "large" | "balanced"): BufferGeometry {
  const { inner, outer } = JACKS[size];
  const profile: LathePoint[] = [
    [inner, -SOCKET_DEPTH],
    [inner, 0.0011],
    [inner + 0.0004, 0.0015],
    [outer - 0.0005, 0.0015],
    [outer, 0.001],
    [outer, 0],
  ];
  return buildLathe(profile, 48);
}

function toggleSwitch(): BufferGeometry[] {
  const nut = buildLathe(roundedDiscProfile(0.0055, 0.0024, 0.0004), 6);
  const bushing = buildLathe([[0, 0], [0.0031, 0], [0.0031, 0.0058], [0, 0.0058]], 24);
  const lever = buildLathe(
    [
      [0, 0],
      [0.0016, 0],
      [0.0019, 0.011],
      [0.0024, 0.0118],
      [0.0026, 0.0132],
      [0.0021, 0.0146],
      [0, 0.0149],
    ],
    24,
  );
  // Built along +Y (out of the panel); −Z here is up once the switch is turned to face the front.
  return [nut, bushing.translate(0, 0.0012, 0), moved(lever, [0, 0.0066, 0], [-TOGGLE_TILT, 0, 0])];
}

export function buildControlGroups(controls: FrontControls): GeometryGroups<ControlGroup> {
  const parts: Record<ControlGroup, BufferGeometry[]> = { knobs: [], pointers: [], gaps: [], chrome: [], litLeds: [], jewel: [] };
  const face = controls.faceZ;
  for (const knob of controls.knobs) {
    parts.knobs.push(onKnob(knobBody(knob), knob));
    parts.pointers.push(onKnob(knobPointer(knob), knob));
  }
  if (controls.power) {
    const { x, y, radius } = controls.power;
    parts.knobs.push(moved(buildKnob({ radius, height: 0.0045, chamfer: 0.0009, dish: 0.0005 }), [x, y, face + 0.0003], FACING_FRONT));
    parts.gaps.push(moved(buildLathe(roundedDiscProfile(radius + 0.0008, 0.0004, 0.00015), 48), [x, y, face - 0.0002], FACING_FRONT));
  }
  for (const jack of controls.jacks) {
    parts.chrome.push(moved(jackRing(jack.size), [jack.x, jack.y, face], FACING_FRONT));
    // The socket's bore: a dark disc just proud of the face inside the nut.
    parts.gaps.push(moved(buildLathe(roundedDiscProfile(JACKS[jack.size].inner, 0.0002, 0.00005), 32), [jack.x, jack.y, face - 0.00015], FACING_FRONT));
  }
  for (const led of controls.leds) {
    const dot = moved(buildLathe(roundedDiscProfile(led.radius, 0.0007, 0.0003), 24), [led.x, led.y, face - 0.0002], FACING_FRONT);
    (led.lit ? parts.litLeds : parts.gaps).push(dot);
  }
  if (controls.toggle) {
    const { x, y } = controls.toggle;
    parts.chrome.push(...toggleSwitch().map((part) => moved(part, [x, y, face], FACING_FRONT)));
  }
  if (controls.pilot) {
    const { x, y } = controls.pilot;
    const bezel = buildLathe([[0.0042, 0.0034], [0.0062, 0.0026], [0.0068, 0.0012], [0.0068, 0], [0.0042, 0]], 48);
    parts.chrome.push(moved(bezel, [x, y, face], FACING_FRONT));
    parts.jewel.push(moved(buildLathe(roundedDiscProfile(0.0043, 0.0052, 0.0026, 8), 48), [x, y, face], FACING_FRONT));
  }
  return groupGeometries(parts);
}
