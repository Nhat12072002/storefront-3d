import { CatmullRomCurve3, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import type { ModelDimensions } from "../types";
import { buildStrip } from "./strip-geometry";
import { buildStripPath, offsetPoint, pointAt, type StripPath } from "./strip-path";

/**
 * Halde Post: a cast-iron base on a felt pad, a powder-coated steel post, a cable hook half way
 * up, and at the top a leather-wrapped saddle curved like the inside of a headband, held by a
 * turned cup. Catalog size: height × base diameter × base diameter (the catalog only names the
 * height and the base, so the default is the 240 mm version).
 */
export const POST_DEFAULT_DIMENSIONS: ModelDimensions = [0.24, 0.11, 0.11];

const LATHE_SEGMENTS = 96;
const ARC_STEPS = 8;
const POST = {
  felt: 0.0015,
  feltInset: 0.0015,
  /** 1.1 kg of cast iron in a 110 mm disc is about 16 mm thick. */
  baseHeight: 0.016,
  baseBottomRound: 0.0015,
  baseTopRound: 0.006,
  /** The top face rises this much from the rim to the boss, like a cast lid. */
  baseCrown: 0.003,
  bossRadius: 0.0145,
  bossHeight: 0.005,
  bossRound: 0.002,
  bossFillet: 0.003,
  postRadius: 0.008,
  /** Saddle: centre-line radius and sweep of its curve, section and soft edges. */
  saddleRadius: 0.09,
  saddleSweep: (70 * Math.PI) / 180,
  saddleWidth: 0.036,
  saddleThickness: 0.014,
  saddleEdge: 0.0065,
  mountRadius: 0.0118,
  mountHeight: 0.012,
  /** The mount's rim sinks into the saddle's underside so the curved leather meets it closely. */
  mountEmbed: 0.0018,
  hookRod: 0.005,
  hookReach: 0.011,
  hookBend: 0.0045,
  hookRise: 0.0075,
  hookHeightShare: 0.5,
  stitchFromEdge: 0.0005,
  stitchMargin: 0.016,
} as const;

export interface PostLayout {
  height: number;
  baseRadius: number;
  baseTop: number;
  saddle: StripPath;
  saddleBottom: number;
  hookY: number;
}

export function computePostLayout([height, diameter]: ModelDimensions): PostLayout {
  const half = POST.saddleSweep / 2;
  const centerY = height - POST.saddleThickness / 2 - POST.saddleRadius;
  const saddle = buildStripPath(
    { x: -POST.saddleRadius * Math.sin(half), y: centerY + POST.saddleRadius * Math.cos(half), heading: half },
    [{ kind: "arc", radius: POST.saddleRadius, sweep: POST.saddleSweep }],
  );
  const baseTop = POST.felt + POST.baseHeight;
  return { height, baseRadius: diameter / 2, baseTop, saddle, saddleBottom: height - POST.saddleThickness, hookY: baseTop + (height - baseTop) * POST.hookHeightShare };
}

function arc(centerR: number, centerY: number, radius: number, from: number, to: number): LathePoint[] {
  const points: LathePoint[] = [];
  for (let step = 0; step <= ARC_STEPS; step += 1) {
    const angle = from + ((to - from) * step) / ARC_STEPS;
    points.push([centerR + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius]);
  }
  return points;
}

/** Cast base: rounded foot edge, a soft top edge, a crowned top face and a filleted boss. */
function baseProfile(layout: PostLayout): LathePoint[] {
  const radius = layout.baseRadius;
  const bottom = POST.felt;
  const top = layout.baseTop;
  const rimTop = top - POST.baseCrown;
  const { baseBottomRound: low, baseTopRound: high, bossRadius, bossHeight, bossRound, bossFillet } = POST;
  const slope = Math.atan(POST.baseCrown / (radius - high - bossRadius - bossFillet));
  return [
    [0, bottom],
    ...arc(radius - low, bottom + low, low, -Math.PI / 2, 0),
    ...arc(radius - high, rimTop - high * Math.cos(slope), high, 0, Math.PI / 2 - slope),
    ...arc(bossRadius + bossFillet, top + bossFillet, bossFillet, -Math.PI / 2 - slope, -Math.PI),
    ...arc(bossRadius - bossRound, top + bossHeight - bossRound, bossRound, 0, Math.PI / 2),
    [0, top + bossHeight],
  ];
}

function mountProfile(layout: PostLayout): LathePoint[] {
  const top = layout.saddleBottom + POST.mountEmbed;
  const bottom = top - POST.mountHeight;
  return [
    [POST.postRadius * 0.6, bottom],
    [POST.postRadius + 0.0006, bottom],
    [POST.postRadius + 0.0012, bottom + 0.0025],
    ...arc(POST.mountRadius - 0.0012, top - 0.0012, 0.0012, -Math.PI / 4, Math.PI / 2),
    [0, top],
  ];
}

function buildHook(layout: PostLayout): BufferGeometry {
  const path = buildStripPath({ x: POST.postRadius - 0.002, y: layout.hookY, heading: 0 }, [
    { kind: "line", length: POST.hookReach },
    { kind: "arc", radius: POST.hookBend, sweep: -Math.PI / 2 },
    { kind: "line", length: POST.hookRise },
  ]);
  return buildStrip({ path, from: 0, to: path.length, width: POST.hookRod, thickness: POST.hookRod, edgeRadius: POST.hookRod / 2, endRadius: POST.hookRod * 0.45, cornerRadius: 0 });
}

export interface PostGeometries {
  base: BufferGeometry;
  felt: BufferGeometry;
  /** Post, saddle mount and cable hook: one powder-coated part. */
  frame: BufferGeometry;
  saddle: BufferGeometry;
}

export function buildPostGeometries(layout: PostLayout): PostGeometries {
  const postTop = layout.saddleBottom;
  const post = buildLathe(
    [
      [0, layout.baseTop],
      [POST.postRadius, layout.baseTop],
      [POST.postRadius, postTop],
      [0, postTop],
    ],
    48,
  );
  const parts = [post, buildLathe(mountProfile(layout), LATHE_SEGMENTS), buildHook(layout)];
  const frame = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  frame.computeBoundingSphere();
  const saddle = buildStrip({
    path: layout.saddle,
    from: 0,
    to: layout.saddle.length,
    width: POST.saddleWidth,
    thickness: POST.saddleThickness,
    edgeRadius: POST.saddleEdge,
    endRadius: POST.saddleEdge,
    cornerRadius: POST.saddleWidth / 2 - 0.001,
  });
  return {
    base: buildLathe(baseProfile(layout), LATHE_SEGMENTS),
    felt: buildLathe(roundedDiscProfile(layout.baseRadius - POST.feltInset, POST.felt, 0.0005), LATHE_SEGMENTS),
    frame,
    saddle,
  };
}

const STITCH_SAMPLES = 40;

/** Top-stitching along both sides of the saddle's crown. */
export function saddleStitchCurves(layout: PostLayout): CatmullRomCurve3[] {
  const surface = -POST.saddleThickness / 2;
  const z = POST.saddleWidth / 2 - POST.saddleEdge - POST.stitchFromEdge;
  const from = POST.stitchMargin;
  const to = layout.saddle.length - POST.stitchMargin;
  return [-z, z].map((rowZ) => {
    const points: Vector3[] = [];
    for (let index = 0; index <= STITCH_SAMPLES; index += 1) {
      const [x, y] = offsetPoint(pointAt(layout.saddle, from + ((to - from) * index) / STITCH_SAMPLES), surface);
      points.push(new Vector3(x, y, rowZ));
    }
    return new CatmullRomCurve3(points);
  });
}

export function postDetailFocus(layout: PostLayout): { center: Vector3; size: number } {
  return { center: new Vector3(0, layout.height - POST.saddleThickness * 1.2, 0), size: POST.saddleRadius * 1.05 };
}

export function postLayoutKey(layout: PostLayout): string {
  return [layout.height, layout.baseRadius].map(String).join(":");
}
