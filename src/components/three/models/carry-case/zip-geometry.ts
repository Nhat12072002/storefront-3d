import { CatmullRomCurve3, Matrix4, Vector3, type BufferGeometry } from "three";

import { mergeParts } from "../../geometry/parts";
import { buildSlab } from "../../geometry/rounded-slab";
import { buildSweep, superellipseSection } from "../../geometry/sweep";
import type { CarryCaseLayout } from "./layout";
import { buildHullSlab, type HullDisc } from "./rounded-hull";
import { frameMatrix, zipFrame } from "./zip-frame";

/**
 * Hardware of the two-way metal zip and the webbing loop, in metres. Sizes follow a #5 metal zip:
 * teeth about 1.3 mm along the chain at a 1.6 mm pitch, sliders a centimetre long, pulls of 20 mm.
 *
 * Every part is modelled in the local zip frame (x along, y up, z out of the case, z = 0 on the
 * tape) and moved into place with the frame's matrix; parts of one material are merged. Metal
 * parts get planar UVs so their brushing runs straight across each face.
 */
export const TOOTH = { halfAlong: 0.00065, halfHeight: 0.0023, thickness: 0.0012, pitch: 0.0016, stagger: 0.00035 } as const;
/**
 * Slider: a rounded trapezoid, tall at the shoulder where the two rows enter, short at the nose.
 * Its face stays flat: a crown over a trapezoid's scaled outlines would fold along the diagonals.
 */
const SLIDER = { halfAlong: 0.0054, shoulder: 0.0046, nose: 0.0031, corner: 0.0011, thickness: 0.0028, gap: 0.0004 } as const;
/** Bridge on the slider's face that the pull hangs from; it crosses in front of the pull's neck. */
const BRIDGE = { halfAlong: 0.0028, halfHeight: 0.0012, drop: 0.001 } as const;
/** Pull tab: a paddle, narrow at the neck and wide at the foot, leaning back onto the shell. */
const PULL = { neck: 0.0024, foot: 0.0039, length: 0.0205, thickness: 0.0014, lean: 0.09, splay: 0.035 } as const;
const STOP = { halfAlong: 0.0016, halfHeight: 0.0034, thickness: 0.0016 } as const;
/** Webbing loop folded in two, hanging from the seam: 12 mm webbing, 18 mm drop. */
const LOOP = { width: 0.012, thickness: 0.0015, drop: 0.018, fold: 0.0011 } as const;
/** Sliders straddle the chain: their back sits half way into the teeth. */
const SLIDER_BACK = TOOTH.thickness * 0.5;
/** Small overlaps that seat one part in the next without a visible gap. */
const SEAT = 0.0002;

/**
 * One tooth, drawn a few hundred times: flat faces need a single cap ring, and a few bevel steps
 * round edges that are a fraction of a millimetre.
 */
export function buildTooth(): BufferGeometry {
  return buildSlab(
    {
      shape: { a: TOOTH.halfAlong, b: TOOTH.halfHeight, n: 2.4 },
      thickness: TOOTH.thickness,
      backRadius: 0.0002,
      frontRadius: 0.0005,
      bevelSegments: 4,
      capRings: 1,
    },
    16,
    "planar",
  );
}

function block(halfAlong: number, halfHeight: number, thickness: number, exponent: number): BufferGeometry {
  const radius = Math.min(halfAlong, halfHeight, thickness) * 0.4;
  return buildSlab({ shape: { a: halfAlong, b: halfHeight, n: exponent }, thickness, backRadius: radius * 0.5, frontRadius: radius }, 32, "planar");
}

/** Corner discs of a slider whose nose points along +x (`side` = 1) or −x (`side` = −1). */
function sliderDiscs(side: 1 | -1): HullDisc[] {
  const { halfAlong, shoulder, nose, corner } = SLIDER;
  const x = halfAlong - corner;
  const discs: HullDisc[] = [
    { x, y: -(nose - corner), r: corner },
    { x, y: nose - corner, r: corner },
    { x: -x, y: shoulder - corner, r: corner },
    { x: -x, y: -(shoulder - corner), r: corner },
  ];
  // Mirroring reverses the winding; reversing the order restores counter-clockwise.
  return side === 1 ? discs : discs.map((disc) => ({ ...disc, x: -disc.x })).reverse();
}

/** One slider with its bridge and pull, centred on the chain at local x = `along`. */
function puller(along: number, side: 1 | -1): BufferGeometry[] {
  const sliderFront = SLIDER_BACK + SLIDER.thickness;
  const body = buildHullSlab({ discs: sliderDiscs(side), thickness: SLIDER.thickness, backRadius: 0.0004, frontRadius: 0.001 }).translate(
    along,
    0,
    SLIDER_BACK,
  );
  const pullBack = sliderFront - SEAT;
  const pivotY = -BRIDGE.drop;
  // Built hanging from the centre of its neck, so the lean and the splay pivot on the bridge.
  const pull = buildHullSlab({
    discs: [
      { x: 0, y: 0, r: PULL.neck },
      { x: 0, y: -(PULL.length - PULL.neck - PULL.foot), r: PULL.foot },
    ],
    thickness: PULL.thickness,
    backRadius: 0.0004,
    frontRadius: 0.0006,
    frontDome: 0.0002,
  })
    .applyMatrix4(new Matrix4().makeRotationX(PULL.lean))
    .applyMatrix4(new Matrix4().makeRotationZ(PULL.splay * side))
    .translate(along, pivotY, pullBack);
  const bridgeBack = sliderFront - SEAT * 2;
  const bridgeThickness = pullBack + PULL.thickness + SEAT * 4 - bridgeBack;
  const bridge = block(BRIDGE.halfAlong, BRIDGE.halfHeight, bridgeThickness, 3).translate(along, pivotY + PULL.neck * 0.35, bridgeBack);
  return [body, pull, bridge];
}

function place(parts: BufferGeometry[], matrix: Matrix4): BufferGeometry[] {
  return parts.map((part) => part.applyMatrix4(matrix));
}

/** Sliders, pulls and the two end stops, merged in case coordinates. */
export function buildZipHardware(layout: CarryCaseLayout): BufferGeometry {
  const sliders = frameMatrix(zipFrame(layout, layout.sliderAngle, layout.splitY));
  // Closed, the two sliders meet shoulder to shoulder with their noses pointing away.
  const offset = SLIDER.halfAlong + SLIDER.gap / 2;
  const parts = [
    ...place([...puller(-offset, -1), ...puller(offset, 1)], sliders),
    ...[layout.zipFrom, layout.zipTo].flatMap((phi) =>
      place([block(STOP.halfAlong, STOP.halfHeight, STOP.thickness, 3).translate(0, 0, TOOTH.thickness * 0.3)], frameMatrix(zipFrame(layout, phi, layout.splitY))),
    ),
  ];
  return mergeParts(parts);
}

/** Webbing loop sewn into the seam on the side, folded in two and hanging against the base. */
export function buildLoop(layout: CarryCaseLayout): BufferGeometry {
  const frame = zipFrame(layout, layout.loopAngle, layout.splitY);
  const matrix = frameMatrix(frame);
  const wall = layout.tapeInset;
  const inner = wall + LOOP.thickness * 0.6;
  const outer = inner + LOOP.fold * 2;
  const bottom = -LOOP.drop;
  // Local (y, z) points: out of the seam, down against the shell, round the fold and back up.
  const local: ReadonlyArray<readonly [number, number]> = [
    [0.0006, -0.0008],
    [-0.0014, wall * 0.7],
    [-0.005, inner],
    [bottom + LOOP.fold, inner],
    [bottom, inner + LOOP.fold],
    [bottom + LOOP.fold, outer],
    [-0.005, outer],
    [-0.0016, outer - 0.0006],
    [0.0006, wall * 0.4],
  ];
  const points = local.map(([y, z]) => new Vector3(0, y, z).applyMatrix4(matrix));
  const binormal = new Vector3(1, 0, 0).transformDirection(matrix);
  return buildSweep({
    path: new CatmullRomCurve3(points, false, "centripetal"),
    section: superellipseSection(LOOP.thickness, LOOP.width, 5, 28),
    segments: 120,
    binormal,
    caps: true,
  });
}
