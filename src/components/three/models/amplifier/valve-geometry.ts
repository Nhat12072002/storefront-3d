import type { BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { groupGeometries, mergeParts, scatter, type GeometryGroups, type Triple } from "../../geometry/parts";
import { buildRectSlab } from "../../geometry/rect-loft";
import { VALVE_RADIUS, type ValveKind, type ValvePlacement } from "./tube-layout";

/**
 * Valves standing in their sockets on the deck, merged per material across all valves:
 * - glass: the envelope (transmissive; the electrodes are seen through it);
 * - plates: the dark anode plates (with the EL34's cooling wings);
 * - mica: the whitish spacer discs above and below the electrode stack;
 * - getter: the mirror flash inside the dome and the nickel support rods;
 * - glow: the heated cathodes, showing between and beyond the plates;
 * - base: the EL34's brown octal base;
 * - socket: glazed ceramic sockets on the deck.
 * Heights are above the deck; each valve is built once per kind and copied to its places.
 */
export type ValveGroup = "glass" | "plates" | "mica" | "getter" | "glow" | "base" | "socket";

type ValveParts = Record<ValveGroup, BufferGeometry[]>;

interface Envelope {
  radius: number;
  /** Where the glass leaves the base or the socket. */
  bottom: number;
  /** Rise of the rounded shoulder from the bottom to the full radius. */
  shoulder: number;
  /** Top of the straight wall, where the dome starts, and the dome's rise. */
  wallTop: number;
  dome: number;
  tip: { radius: number; height: number };
}

const QUARTER_TURN = Math.PI / 2;
const GLASS_SEGMENTS = 48;
const CURVE_STEPS = 6;
/** The getter flash lines the glass this far inside its outer surface. */
const GLASS_WALL = 0.0006;
const MICA = { thickness: 0.0006, edge: 0.0002 } as const;

const EL34 = {
  socket: { radius: 0.018, height: 0.0035 },
  base: { radius: 0.0152, height: 0.022 },
  envelope: { radius: VALVE_RADIUS.el34, bottom: 0.0245, shoulder: 0.007, wallTop: 0.094, dome: 0.0115, tip: { radius: 0.0024, height: 0.003 } },
  micas: [0.034, 0.0825],
  /** Two plate halves either side of a slot that faces the listener, wings on their outer edges. */
  plate: { bottom: 0.0365, top: 0.0805, halfWidth: 0.0046, halfDepth: 0.0058, gap: 0.0026, wing: 0.0035 },
  cathode: { radius: 0.0011 },
} as const;

const NOVAL = {
  socket: { radius: 0.0125, height: 0.003 },
  envelope: { radius: VALVE_RADIUS.noval, bottom: 0.003, shoulder: 0.0025, wallTop: 0.04, dome: 0.0072, tip: { radius: 0.0018, height: 0.0025 } },
  micas: [0.0105, 0.0298],
  /** Twin triode: two small plate boxes side by side, each a front and a back plate. */
  plate: { bottom: 0.013, top: 0.028, halfWidth: 0.0032, offset: 0.0047, spacing: 0.0022, thickness: 0.0006 },
  cathode: { radius: 0.0006, bottom: 0.011, top: 0.0295 },
  getterRing: { radius: 0.0042, height: 0.0012, y: 0.0335 },
} as const;

function lathe(profile: readonly LathePoint[], segments = GLASS_SEGMENTS): BufferGeometry {
  return buildLathe(profile, segments);
}

function disc(radius: number, thickness: number, edge: number, y: number, segments = GLASS_SEGMENTS): BufferGeometry {
  return lathe(roundedDiscProfile(radius, thickness, edge), segments).translate(0, y, 0);
}

/** Straight rod (support rods, cathodes) on the valve's axis lines. */
function rod(radius: number, bottom: number, top: number, x: number, z: number): BufferGeometry {
  return lathe([[0, bottom], [radius, bottom], [radius, top], [0, top]], 10).translate(x, 0, z);
}

/** Point on the dome (an ellipse quadrant from the wall top to the axis), `inset` inside the glass. */
function domePoint(envelope: Envelope, angle: number, inset = 0): LathePoint {
  return [(envelope.radius - inset) * Math.cos(angle), envelope.wallTop + (envelope.dome - inset) * Math.sin(angle)];
}

/** Rounded shoulder out of the base, straight wall, dome, and the sealed exhaust tip on top. */
function envelopeProfile(envelope: Envelope): LathePoint[] {
  const { radius, bottom, shoulder, tip } = envelope;
  const neck = radius * 0.83;
  const profile: LathePoint[] = [];
  for (let step = 0; step <= CURVE_STEPS; step += 1) {
    const angle = (step / CURVE_STEPS) * QUARTER_TURN;
    profile.push([neck + (radius - neck) * Math.sin(angle), bottom + shoulder * (1 - Math.cos(angle))]);
  }
  const tipAngle = Math.acos(Math.min((tip.radius * 1.25) / radius, 1));
  for (let step = 0; step <= CURVE_STEPS * 2; step += 1) profile.push(domePoint(envelope, (step / (CURVE_STEPS * 2)) * tipAngle));
  const [, tipBase] = domePoint(envelope, tipAngle);
  profile.push([tip.radius, tipBase + tip.height * 0.35], [tip.radius * 0.8, tipBase + tip.height * 0.8], [tip.radius * 0.4, tipBase + tip.height], [0, tipBase + tip.height]);
  return profile;
}

/** Mirror flash on the inside of the dome, from a little below the wall top to the axis. */
function getterFlash(envelope: Envelope, drop: number): BufferGeometry {
  const profile: LathePoint[] = [[envelope.radius - GLASS_WALL, envelope.wallTop - drop]];
  for (let step = 0; step <= CURVE_STEPS * 2; step += 1) profile.push(domePoint(envelope, (step / (CURVE_STEPS * 2)) * QUARTER_TURN, GLASS_WALL));
  return lathe(profile);
}

/** Corner steps of a plate's outline: plates are a few millimetres across and seen through glass. */
const PLATE_CORNER_STEPS = 3;

/** Box of a plate (or wing) standing on the deck's axis: buildRectSlab extrudes along +Z, turned up. */
function upright(halfWidth: number, halfDepth: number, bottom: number, top: number, x: number, z: number): BufferGeometry {
  const edge = Math.min(halfWidth, halfDepth) * 0.6;
  return buildRectSlab({
    outline: { halfWidth, halfHeight: halfDepth, radius: edge },
    back: bottom,
    front: top,
    backRadius: 0.0002,
    frontRadius: 0.0002,
    cornerSteps: PLATE_CORNER_STEPS,
  })
    .rotateX(-QUARTER_TURN)
    .translate(x, 0, z);
}

function el34Parts(): ValveParts {
  const { socket, base, envelope, micas, plate, cathode } = EL34;
  const plates: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * (plate.gap / 2 + plate.halfWidth);
    plates.push(upright(plate.halfWidth, plate.halfDepth, plate.bottom, plate.top, x, 0));
    plates.push(upright(plate.wing / 2, 0.00025, plate.bottom, plate.top, side * (plate.gap / 2 + plate.halfWidth * 2 + plate.wing / 2), 0));
  }
  const micaRadius = envelope.radius - GLASS_WALL * 1.6;
  const rods = [-1, 1].map((side) => rod(0.0005, micas[0], micas[1] + 0.006, 0, side * (plate.halfDepth + 0.0026)));
  return {
    socket: [disc(socket.radius, socket.height, 0.001, 0)],
    base: [disc(base.radius, base.height, 0.0016, socket.height)],
    glass: [lathe(envelopeProfile(envelope))],
    plates,
    mica: micas.map((y) => disc(micaRadius, MICA.thickness, MICA.edge, y, 40)),
    getter: [getterFlash(envelope, 0.004), ...rods],
    glow: [rod(cathode.radius, micas[0] + MICA.thickness, micas[1], 0, 0)],
  };
}

function novalParts(): ValveParts {
  const { socket, envelope, micas, plate, cathode, getterRing } = NOVAL;
  const plates: BufferGeometry[] = [];
  const glow: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * plate.offset;
    for (const face of [-1, 1]) plates.push(upright(plate.halfWidth, plate.thickness / 2, plate.bottom, plate.top, x, face * plate.spacing));
    glow.push(rod(cathode.radius, cathode.bottom, cathode.top, x, 0));
  }
  const micaRadius = envelope.radius - GLASS_WALL * 1.6;
  const ringTop = micas[1] + MICA.thickness;
  return {
    socket: [disc(socket.radius, socket.height, 0.0009, 0)],
    base: [],
    glass: [lathe(envelopeProfile(envelope))],
    plates,
    mica: micas.map((y) => disc(micaRadius, MICA.thickness * 0.8, MICA.edge, y, 40)),
    // The getter ring stands on a short stem above the top mica.
    getter: [getterFlash(envelope, 0.003), disc(getterRing.radius, getterRing.height, 0.0004, getterRing.y, 32), rod(0.0004, ringTop, getterRing.y, 0, 0)],
    glow,
  };
}

const BUILDERS: Record<ValveKind, () => ValveParts> = { el34: el34Parts, noval: novalParts };

export function buildValveGroups(valves: readonly ValvePlacement[], deckY: number): GeometryGroups<ValveGroup> {
  const groups: ValveParts = { glass: [], plates: [], mica: [], getter: [], glow: [], base: [], socket: [] };
  for (const kind of Object.keys(BUILDERS) as ValveKind[]) {
    const positions: Triple[] = valves.filter((valve) => valve.kind === kind).map((valve) => [valve.x, deckY, valve.z]);
    if (positions.length === 0) continue;
    const parts = BUILDERS[kind]();
    for (const name of Object.keys(parts) as ValveGroup[]) {
      const list = parts[name];
      if (list.length > 0) groups[name].push(scatter(list.length === 1 ? list[0] : mergeParts(list), positions));
    }
  }
  return groupGeometries(groups);
}
