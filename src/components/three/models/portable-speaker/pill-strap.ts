import { CatmullRomCurve3, Matrix4, Vector3, type BufferGeometry } from "three";

import { buildSlab } from "../../geometry/rounded-slab";
import { buildSweep, superellipseSection } from "../../geometry/sweep";
import { PILL, type PillLayout } from "./pill-geometry";

/**
 * Wrist loop of the capsule speaker: a webbing loop leaving the round-over of the left end cap at
 * 45°, both ends gripped by a moulded ferrule set into the cap. The loop lies in the X-Y plane;
 * the webbing's width runs along Z.
 */
const LOOP = { length: 0.036, width: 0.017, strap: 0.011, thickness: 0.0016, base: 0.0021 } as const;
const FERRULE = { halfWidth: 0.0074, halfThickness: 0.0036, length: 0.0078, sunk: 0.0032 } as const;
const EXIT_ANGLE = Math.PI / 4;
const Z_AXIS = new Vector3(0, 0, 1);

interface LoopFrame {
  /** Where the loop leaves the cap surface. */
  exit: Vector3;
  /** Out of the cap, along the loop. */
  out: Vector3;
  /** Across the loop, in its plane. */
  across: Vector3;
}

function loopFrame(layout: PillLayout): LoopFrame {
  // A point on the cap's edge round-over, EXIT_ANGLE from the side wall towards the end face.
  const fillet = PILL.capFillet;
  const rim = layout.radius + PILL.capOverlap;
  const radial = rim - fillet + fillet * Math.cos(EXIT_ANGLE);
  const along = PILL.capLength - fillet + fillet * Math.sin(EXIT_ANGLE);
  const exit = new Vector3(-(layout.half - PILL.capLength + along), layout.axisY + radial, 0);
  const out = new Vector3(-Math.sin(EXIT_ANGLE), Math.cos(EXIT_ANGLE), 0);
  const across = new Vector3(Math.cos(EXIT_ANGLE), Math.sin(EXIT_ANGLE), 0);
  return { exit, out, across };
}

/** Centre line: two parallel strands out of the ferrule, rounding a teardrop loop. */
function loopCurve({ exit, out, across }: LoopFrame): CatmullRomCurve3 {
  const at = (alongOut: number, alongAcross: number) => exit.clone().addScaledVector(out, alongOut).addScaledVector(across, alongAcross);
  const half = LOOP.width / 2;
  return new CatmullRomCurve3(
    [
      at(-FERRULE.sunk, LOOP.base),
      at(FERRULE.length * 0.6, LOOP.base),
      at(LOOP.length * 0.45, half),
      at(LOOP.length * 0.82, half * 0.82),
      at(LOOP.length, 0),
      at(LOOP.length * 0.82, -half * 0.82),
      at(LOOP.length * 0.45, -half),
      at(FERRULE.length * 0.6, -LOOP.base),
      at(-FERRULE.sunk, -LOOP.base),
    ],
    false,
    "centripetal",
  );
}

export function buildPillStrap(layout: PillLayout): { loop: BufferGeometry; ferrule: BufferGeometry } {
  const frame = loopFrame(layout);
  const loop = buildSweep({
    path: loopCurve(frame),
    section: superellipseSection(LOOP.thickness, LOOP.strap, 3.2, 28),
    segments: 160,
    binormal: Z_AXIS,
    caps: true,
  });
  const ferrule = buildSlab(
    { shape: { a: FERRULE.halfWidth, b: FERRULE.halfThickness, n: 3.4 }, thickness: FERRULE.length, backRadius: 0.0004, frontRadius: 0.0014 },
    48,
  ).applyMatrix4(
    new Matrix4().makeBasis(Z_AXIS, frame.across, frame.out).setPosition(frame.exit.clone().addScaledVector(frame.out, -FERRULE.sunk)),
  );
  return { loop, ferrule };
}
