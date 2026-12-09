import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile } from "../../geometry/lathe";
import { mergeParts } from "../../geometry/parts";
import { backRoundOver, buildRectLoft, buildRectSlab, capRings, frontRoundOver, type RectRing } from "../../geometry/rect-loft";
import { insetOutline, type RectOutline } from "../../geometry/rect-outline";
import { buildKnob } from "../shared/knob-geometry";
import { buildDigits, buildGlyph } from "./glyphs";
import { RADIO, type RadioLayout } from "./radio-layout";

/**
 * Geometry of the Sotto Radio in case space (see radio-layout.ts). The sleeve and its recessed
 * front plate are one loft, so the lip that frames the cloth is continuous with the case.
 */
export interface RadioGeometries {
  case: BufferGeometry;
  cloth: BufferGeometry;
  dial: BufferGeometry;
  keys: BufferGeometry;
  /** Dark gaps round the keys and under the dial skirt. */
  wells: BufferGeometry;
  glass: BufferGeometry;
  segments: BufferGeometry;
  pointer: BufferGeometry;
  led: BufferGeometry;
  feet: BufferGeometry;
}

const LIP_STEPS = 4;
const KNOB_CHAMFER = 0.0011;
const KNOB_DISH = 0.0006;
const KNOB_SKIRT = { overhang: 0.0012, height: 0.0016 };
/**
 * Volume pointer: a dot on the dish, turned `angle` radians clockwise from 12 o'clock (about 60 %
 * of the travel), standing just proud of the face it sits in.
 */
const POINTER = { radius: 0.0012, share: 0.72, angle: 0.75, proud: 0.00012 };
const SIGNAL_SIZE = 0.0052;
const READOUT = "98.4";
const QUARTER_TURN = Math.PI / 2;

/** Flat lip band at the front face, then a small round-over turning back into the opening. */
function lipRings(outline: RectOutline, front: number): RectRing[] {
  const rings: RectRing[] = [];
  const round = RADIO.lipRound;
  for (let step = 0; step <= LIP_STEPS; step += 1) {
    const angle = (step / LIP_STEPS) * QUARTER_TURN;
    rings.push({ outline: insetOutline(outline, RADIO.lip - round + round * Math.sin(angle)), z: front - round + round * Math.cos(angle) });
  }
  return rings;
}

function buildCase(layout: RadioLayout): BufferGeometry {
  const { outline, opening, front, back, panel } = layout;
  const plate = { outline: opening, z: panel };
  const rings: RectRing[] = [
    ...capRings(insetOutline(outline, RADIO.edge), back, "back"),
    ...backRoundOver(outline, back, RADIO.edge),
    ...frontRoundOver(outline, front, RADIO.edge),
    ...lipRings(outline, front),
    // Inside wall of the opening down to the plate, then a crease and the plate itself.
    plate,
    plate,
    ...capRings(opening, panel, "front"),
  ];
  return buildRectLoft(rings, { uv: "around" });
}

/** Slab standing out of the plate (or lying on the top face when turned up). */
function inlay(outline: RectOutline, back: number, front: number, frontRadius: number): BufferGeometry {
  return buildRectSlab({ outline, back, front, backRadius: 0, frontRadius, uv: "planar" });
}

function grown(outline: RectOutline, by: number): RectOutline {
  return { halfWidth: outline.halfWidth + by, halfHeight: outline.halfHeight + by, radius: outline.radius + by };
}

function buildDial(layout: RadioLayout): BufferGeometry {
  const { radius, height, ridges } = RADIO.dial;
  return buildKnob({
    radius,
    height,
    chamfer: KNOB_CHAMFER,
    ridges,
    ridgeDepth: 0.0003,
    knurlShare: 0.8,
    dish: KNOB_DISH,
    skirt: { radius: radius + KNOB_SKIRT.overhang, height: KNOB_SKIRT.height },
  })
    .rotateX(QUARTER_TURN)
    .translate(layout.dial.x, layout.dial.y, layout.panel);
}

function buildPointer(layout: RadioLayout): BufferGeometry {
  const { radius, height } = RADIO.dial;
  const reach = (radius - KNOB_CHAMFER) * POINTER.share;
  const faceZ = layout.panel + height - KNOB_DISH * (1 - POINTER.share * POINTER.share);
  return buildLathe(roundedDiscProfile(POINTER.radius, 0.0003, 0.0001), 24)
    .rotateX(QUARTER_TURN)
    .translate(layout.dial.x + Math.sin(POINTER.angle) * reach, layout.dial.y + Math.cos(POINTER.angle) * reach, faceZ - 0.0003 + POINTER.proud);
}

/** Frequency readout on the right of the glass, reception bars on the left. */
function buildSegments(layout: RadioLayout): BufferGeometry {
  const { display, columnX } = layout;
  // Segments sit in the glass: only a hair of their relief shows above its face.
  const glassFront = layout.panel + RADIO.display.proud - 0.00017;
  const digits = buildDigits(READOUT, RADIO.display.digits);
  const right = digits.boundingBox?.max.x ?? 0;
  digits.translate(columnX + display.outline.halfWidth - RADIO.display.pad - right, display.y - RADIO.display.digits / 2, glassFront);
  const signal = buildGlyph("signal", SIGNAL_SIZE).translate(
    columnX - display.outline.halfWidth + RADIO.display.pad + SIGNAL_SIZE / 2,
    display.y - RADIO.display.digits / 2 + SIGNAL_SIZE * 0.42,
    glassFront,
  );
  return mergeParts([digits, signal]);
}

function keyOutline(): RectOutline {
  const { width, depth, radius } = RADIO.keys;
  return { halfWidth: width / 2, halfHeight: depth / 2, radius };
}

/** Keys are built along +Z and turned so +Z points up (their depth then runs along −Z). */
function buildKeys(layout: RadioLayout): BufferGeometry {
  const { height, embed } = RADIO.keys;
  return mergeParts(
    layout.keys.xs.map((x) =>
      inlay(keyOutline(), 0, height + embed, 0.0007)
        .rotateX(-QUARTER_TURN)
        .translate(x, layout.keys.top - embed, layout.keys.z),
    ),
  );
}

function buildWells(layout: RadioLayout): BufferGeometry {
  const keyWells = layout.keys.xs.map((x) =>
    inlay(grown(keyOutline(), RADIO.keys.gap), 0, 0.0003, 0.0001)
      .rotateX(-QUARTER_TURN)
      .translate(x, layout.keys.top - 0.0002, layout.keys.z),
  );
  const dialWell = buildLathe(roundedDiscProfile(RADIO.dial.radius + KNOB_SKIRT.overhang + 0.0008, 0.0003, 0.0001), 72)
    .rotateX(QUARTER_TURN)
    .translate(layout.dial.x, layout.dial.y, layout.panel - 0.0002);
  return mergeParts([...keyWells, dialWell]);
}

function buildFeet(layout: RadioLayout): BufferGeometry {
  const foot = buildLathe(roundedDiscProfile(RADIO.foot.radius, RADIO.feet + 0.0006, 0.0012), 40);
  const parts = layout.feet.map(([x, z]) => foot.clone().translate(x, -layout.outline.halfHeight - RADIO.feet, z));
  foot.dispose();
  return mergeParts(parts);
}

export function buildRadioGeometries(layout: RadioLayout): RadioGeometries {
  const { panel, display, columnX } = layout;
  return {
    case: buildCase(layout),
    cloth: inlay(layout.cloth.outline, panel - 0.0005, panel + RADIO.clothProud, RADIO.clothRound).translate(layout.cloth.x, 0, 0),
    dial: buildDial(layout),
    keys: buildKeys(layout),
    wells: buildWells(layout),
    glass: inlay(display.outline, panel - 0.0004, panel + RADIO.display.proud, 0.0005).translate(columnX, display.y, 0),
    segments: buildSegments(layout),
    pointer: buildPointer(layout),
    led: buildLathe(roundedDiscProfile(RADIO.led.radius, 0.0005, 0.0003), 24)
      .rotateX(QUARTER_TURN)
      .translate(layout.led.x, layout.led.y, panel - 0.0001),
    feet: buildFeet(layout),
  };
}
