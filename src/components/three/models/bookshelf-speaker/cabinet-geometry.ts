import { CircleGeometry, type BufferGeometry } from "three";

import { grainScaleToFit, scaleGrain, squareAroundUvs } from "../../geometry/grain-uv";
import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { groupGeometries, moved, scatter, type GeometryGroups, type Triple } from "../../geometry/parts";
import { buildRectFace, type FaceHole } from "../../geometry/rect-face";
import { backRoundOver, buildRectLoft, buildRectSlab, frontRoundOver, type RectRing } from "../../geometry/rect-loft";
import { insetOutline, type RectOutline } from "../../geometry/rect-outline";
import { buildRectWell, rectWellOpening } from "../../geometry/rect-well";
import { addTangents } from "../../geometry/tangents";
import { WOOD_COLOR } from "../../materials/procedural-textures";
import { buildTweeterGeometries, buildWooferGeometries, driverHoleRadius } from "./driver-geometry";
import { BADGE, type BookshelfLayout } from "./layout";

/**
 * One loudspeaker cabinet in its own frame (centre of the box at the origin, baffle face at
 * z = depth / 2), merged per material:
 * - shell: the veneered or lacquered wrap (sides, top, bottom) and the back panel, with the rear
 *   port's opening. The wrap rounds over at the back and meets the baffle in a hairline joint;
 * - baffle: the front panel with its chamfered edge and the openings for the drivers and the slot;
 * - drivers: trim rings, waveguides, surrounds, cones, dust caps and domes (driver-geometry.ts);
 * - port / port floor: the flared rear port or the front slot, dark inside;
 * - feet: rubber pads under bookshelf and monitor cabinets;
 * - plinth: a tower stands on an aluminium plinth, held off it by a dark spacer, on four spikes
 *   in floor protectors;
 * - badge and light: the metal name badge and the status light on the baffle.
 *
 * Grain runs round the wrap the way a veneer is laid (up one side, over the top, down the other)
 * and up the baffle and the back, every panel stretched along the grain as much as the wrap is,
 * so the whole cabinet shows the same long, straight figure.
 */
export type CabinetPart =
  | "shell"
  | "baffle"
  | "grille"
  | "trim"
  | "waveguide"
  | "screws"
  | "surround"
  | "cone"
  | "cap"
  | "dome"
  | "port"
  | "portFloor"
  | "feet"
  | "plinth"
  | "spacer"
  | "spikes"
  | "discs"
  | "badge"
  | "light";

const QUARTER_TURN = Math.PI / 2;
/** Round-over where the wrap meets the baffle: the two of them draw the hairline joint. */
const JOINT = 0.0007;
/** Rear port: flared mouth, a short flange on the back panel, and a tube deep into the box. */
const REAR_PORT = { flare: 0.0075, flangeWidth: 0.0035, flangeHeight: 0.0012, depth: 0.11, flareSteps: 8 } as const;
/** Front slot: rounded lip, then dark walls back into the baffle. */
const SLOT = { lip: 0.0024, depth: 0.04 } as const;
const PAD = { radius: 0.011, inset: 0.024, segments: 32 } as const;
/**
 * Tower stand, bottom to top (sums to the format's stand height): floor protector, spike with its
 * lock nut, the plinth plate and the spacer between plinth and cabinet.
 */
const PLINTH = { disc: 0.004, spike: 0.016, plate: 0.012, overhangX: 0.024, overhangZ: 0.016, corner: 0.012, edge: 0.002 } as const;
const SPACER_INSET = 0.022;
const SPIKE = { inset: 0.02, radius: 0.0052, nut: 0.0075, discRadius: 0.0125 } as const;
const LIGHT = { radius: 0.0019, height: 0.0006 } as const;
/** Fabric grille on a frame, held off the drivers by its pins. */
const GRILLE = { standoff: 0.0058, thickness: 0.009, inset: 0.0012, edge: 0.0035 } as const;

function slotOutline(layout: BookshelfLayout): RectOutline {
  const { halfWidth, halfHeight } = layout.spec.portSlot;
  return { halfWidth, halfHeight, radius: halfHeight };
}

/** Sides, top and bottom lofted from the back panel to the joint, and the back panel itself. */
function buildShell(layout: BookshelfLayout): BufferGeometry[] {
  const { outline, back, baffleBack, spec } = layout;
  const rings: RectRing[] = [...backRoundOver(outline, back, spec.backRadius), ...frontRoundOver(outline, baffleBack, JOINT)];
  const wrap = squareAroundUvs(buildRectLoft(rings, { uv: "around" }), rings.length);
  const holes: FaceHole[] =
    spec.port === "rear" ? [{ kind: "circle", x: 0, y: layout.portY, radius: spec.rearPortRadius + REAR_PORT.flare }] : [];
  const panel = buildRectFace({ outline: insetOutline(outline, spec.backRadius), z: back, holes, facing: -1 });
  return [wrap, panel];
}

function baffleHoles(layout: BookshelfLayout): FaceHole[] {
  const holes: FaceHole[] = layout.drivers.map((driver) => ({
    kind: "circle",
    x: 0,
    y: driver.y,
    radius: driverHoleRadius(driver.kind === "tweeter" ? "tweeter" : "cone", driver.radius),
  }));
  if (layout.spec.port === "front-slot") holes.push({ kind: "rect", x: 0, y: layout.portY, outline: rectWellOpening(slotOutline(layout), SLOT.lip) });
  return holes;
}

/** The baffle: edges from the joint to the chamfer (a crisp crease each side of it), then the face. */
function buildBaffle(layout: BookshelfLayout): BufferGeometry[] {
  const { outline, face, front, baffleBack, spec } = layout;
  const chamferStart = front - spec.chamferDepth;
  const rings: RectRing[] = [
    ...backRoundOver(outline, baffleBack, JOINT),
    { outline, z: chamferStart },
    { outline, z: chamferStart },
    { outline: face, z: front },
  ];
  const edges = squareAroundUvs(buildRectLoft(rings, { uv: "around" }), rings.length);
  const panel = buildRectFace({ outline: face, z: front, holes: baffleHoles(layout) });
  return [edges, panel];
}

/** Lays one grain over every panel, at the stretch that fits the wrap (the longest run) in a tile. */
function layGrain(shell: BufferGeometry[], baffle: BufferGeometry[]) {
  const scale = grainScaleToFit(shell[0], WOOD_COLOR.tileMetres);
  [...shell, ...baffle].forEach((part) => scaleGrain(part, scale));
}

type Parts = Record<CabinetPart, BufferGeometry[]>;

function addDrivers(layout: BookshelfLayout, parts: Parts) {
  for (const driver of layout.drivers) {
    const at: Triple = [0, driver.y, layout.front];
    if (driver.kind === "tweeter") {
      const tweeter = buildTweeterGeometries(driver.radius);
      parts.waveguide.push(moved(tweeter.waveguide, at));
      parts.trim.push(moved(tweeter.trim, at));
      parts.surround.push(moved(tweeter.surround, at));
      parts.dome.push(moved(tweeter.dome, at));
    } else {
      const cone = buildWooferGeometries(driver.radius);
      parts.trim.push(moved(cone.ring, at));
      parts.screws.push(moved(cone.screws, at));
      parts.surround.push(moved(cone.surround, at));
      parts.cone.push(moved(cone.cone, at));
      parts.cap.push(moved(cone.cap, at));
    }
  }
}

/** Flat disc facing +Z (port floors). */
function disc(radius: number): BufferGeometry {
  return addTangents(new CircleGeometry(radius, 48));
}

/**
 * Rear port as a lathe whose axis points out of the back panel: the tube runs into the box,
 * flares out to the panel and rolls over it in a low flange. Seen from either side (double-sided
 * material), so the profile's direction does not matter.
 */
function addRearPort(layout: BookshelfLayout, parts: Parts) {
  const radius = layout.spec.rearPortRadius;
  const { flare, flangeWidth, flangeHeight, depth, flareSteps } = REAR_PORT;
  const mouth = radius + flare;
  const profile: LathePoint[] = [[radius, -depth]];
  for (let step = 0; step <= flareSteps; step += 1) {
    const angle = Math.PI - (step / flareSteps) * QUARTER_TURN;
    profile.push([mouth + flare * Math.cos(angle), -flare + flare * Math.sin(angle)]);
  }
  profile.push([mouth + flangeWidth * 0.35, flangeHeight], [mouth + flangeWidth * 0.8, flangeHeight * 0.8], [mouth + flangeWidth, 0]);
  // Lathe axis +Y turned to −Z: positive heights stand out of the back panel.
  const at: Triple = [0, layout.portY, layout.back];
  parts.port.push(moved(buildLathe(profile, 64), at, [-QUARTER_TURN, 0, 0]));
  parts.portFloor.push(moved(disc(radius), [0, layout.portY, layout.back + depth], [0, Math.PI, 0]));
}

function addFrontSlot(layout: BookshelfLayout, parts: Parts) {
  const outline = slotOutline(layout);
  const at: Triple = [0, layout.portY, layout.front];
  parts.port.push(moved(buildRectWell(outline, SLOT.depth, SLOT.lip), at));
  parts.portFloor.push(moved(buildRectFace({ outline, z: -SLOT.depth }), at));
}

/**
 * Slab lying flat: built along +Z with its plan in XY, then turned so +Z points up. Planar UVs
 * brush the plate along its width.
 */
function flatSlab(plan: RectOutline, bottom: number, height: number, edge: number): BufferGeometry {
  return buildRectSlab({ outline: plan, back: 0, front: height, backRadius: edge * 0.5, frontRadius: edge, uv: "planar" })
    .rotateX(-QUARTER_TURN)
    .translate(0, bottom, 0);
}

function addPlinth(layout: BookshelfLayout, parts: Parts) {
  const { spec, width, depth, cabinetHeight } = layout;
  const ground = -cabinetHeight / 2 - spec.standHeight;
  const plateBottom = ground + PLINTH.disc + PLINTH.spike;
  const spacerBottom = plateBottom + PLINTH.plate;
  const plan: RectOutline = { halfWidth: width / 2 + PLINTH.overhangX, halfHeight: depth / 2 + PLINTH.overhangZ, radius: PLINTH.corner };
  parts.plinth.push(flatSlab(plan, plateBottom, PLINTH.plate, PLINTH.edge));
  const spacer = insetOutline({ halfWidth: width / 2, halfHeight: depth / 2, radius: spec.edgeRadius }, SPACER_INSET);
  parts.spacer.push(flatSlab(spacer, spacerBottom - 0.0005, -cabinetHeight / 2 - spacerBottom + 0.001, 0.0004));

  const spike = buildLathe(
    [
      [0, 0],
      [SPIKE.radius * 0.55, PLINTH.spike * 0.3],
      [SPIKE.radius, PLINTH.spike * 0.62],
      [SPIKE.nut - 0.0006, PLINTH.spike * 0.66],
      [SPIKE.nut, PLINTH.spike * 0.7],
      [SPIKE.nut, PLINTH.spike - 0.0006],
      [SPIKE.nut - 0.0006, PLINTH.spike],
      [0, PLINTH.spike],
    ],
    48,
  );
  const disc = buildLathe(roundedDiscProfile(SPIKE.discRadius, PLINTH.disc, PLINTH.disc * 0.45), 48);
  const x = plan.halfWidth - SPIKE.inset;
  const z = plan.halfHeight - SPIKE.inset;
  const corners: Triple[] = [[-x, 0, -z], [x, 0, -z], [-x, 0, z], [x, 0, z]];
  parts.spikes.push(scatter(spike, corners.map(([cx, , cz]) => [cx, ground + PLINTH.disc, cz] as const)));
  parts.discs.push(scatter(disc, corners.map(([cx, , cz]) => [cx, ground, cz] as const)));
}

function addFeet(layout: BookshelfLayout, parts: Parts) {
  const { spec, width, depth, cabinetHeight } = layout;
  if (spec.stand === "plinth") {
    addPlinth(layout, parts);
    return;
  }
  const pad = buildLathe(roundedDiscProfile(PAD.radius, spec.standHeight, spec.standHeight * 0.45), PAD.segments);
  const x = width / 2 - PAD.inset;
  const z = depth / 2 - PAD.inset;
  const y = -cabinetHeight / 2 - spec.standHeight;
  parts.feet.push(scatter(pad, [[-x, y, -z], [x, y, -z], [-x, y, z], [x, y, z]]));
}

function addBadgeAndLight(layout: BookshelfLayout, parts: Parts) {
  if (layout.badgeY !== null) {
    const outline: RectOutline = { halfWidth: BADGE.width / 2, halfHeight: BADGE.height / 2, radius: BADGE.height * 0.22 };
    // Planar UVs: the brushing runs straight across the face of the badge.
    const badge = buildRectSlab({ outline, back: -0.0002, front: BADGE.thickness, backRadius: 0.0001, frontRadius: BADGE.thickness * 0.45, uv: "planar" });
    parts.badge.push(moved(badge, [0, layout.badgeY, layout.front]));
  }
  if (layout.statusLight) {
    const light = buildLathe(roundedDiscProfile(LIGHT.radius, LIGHT.height, LIGHT.height * 0.9), 24);
    parts.light.push(moved(light, [layout.statusLight.x, layout.statusLight.y, layout.front], [QUARTER_TURN, 0, 0]));
  }
}

function addGrille(layout: BookshelfLayout, parts: Parts) {
  if (!layout.params.grille) return;
  const outline = insetOutline(layout.face, GRILLE.inset);
  const back = layout.front + GRILLE.standoff;
  parts.grille.push(buildRectSlab({ outline, back, front: back + GRILLE.thickness, backRadius: 0.001, frontRadius: GRILLE.edge, uv: "planar" }));
}

export function buildCabinetGroups(layout: BookshelfLayout): GeometryGroups<CabinetPart> {
  const shell = buildShell(layout);
  const baffle = buildBaffle(layout);
  layGrain(shell, baffle);
  const parts: Parts = {
    shell,
    baffle,
    grille: [],
    trim: [],
    waveguide: [],
    screws: [],
    surround: [],
    cone: [],
    cap: [],
    dome: [],
    port: [],
    portFloor: [],
    feet: [],
    plinth: [],
    spacer: [],
    spikes: [],
    discs: [],
    badge: [],
    light: [],
  };
  addDrivers(layout, parts);
  if (layout.spec.port === "rear") addRearPort(layout, parts);
  else addFrontSlot(layout, parts);
  addFeet(layout, parts);
  addBadgeAndLight(layout, parts);
  addGrille(layout, parts);
  return groupGeometries(parts);
}
