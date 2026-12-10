import { Float32BufferAttribute, Vector3, type BufferGeometry } from "three";

import { mergeParts } from "../../geometry/parts";
import { backRoundOver, buildRectLoft, capRings, frontRoundOver, type RectRing } from "../../geometry/rect-loft";
import { insetOutline, type RectOutline } from "../../geometry/rect-outline";
import type { SoundbarLayout } from "./layout";

/**
 * Milled aluminium end caps. Each cap is a thick plate in the bar's silhouette with a generous
 * round-over on its outer face, a faint crown across that face and a shallow recess in it holding
 * the perforated cover of the side-firing driver (the bar sends part of its sound out of each end).
 *
 * The whole cap is one loft of concentric rings (back face, round-overs, the crowned face, the
 * recess walls). Its brushing runs vertically: brushed metal stretches highlights across the
 * grain, so a vertical grain spreads each reflection sideways towards the studio's front panel.
 * With the grain running front to back, the sideways-facing face would mirror a single grey tent
 * wall and read as dark plastic.
 *
 * Built along +Z (outer face towards +Z) and turned to face ±X.
 */
const RECESS = { widthShare: 0.56, heightShare: 0.46, radius: 0.006, depth: 0.0011 } as const;
/** Rise of the outer face from its round-over to the recess lip (a soft gradient across the face). */
const CROWN = 0.0009;
const FACE_RINGS = 10;
const COVER_THICKNESS = 0.0004;
const QUARTER_TURN = Math.PI / 2;
/** The grain runs along the cap's local +Y; where a surface faces straight up, along +X. */
const GRAIN = new Vector3(0, 1, 0);
const ACROSS = new Vector3(1, 0, 0);
const NEAR_VERTICAL = 0.999;
/**
 * Tangent handedness: with u up the cap and v across it, the outer face needs a mirrored frame.
 * One sign for the whole cap; only the hidden inner face would want the other.
 */
const HANDEDNESS = -1;

export interface CapGeometries {
  /** Both end caps (accent metal). */
  caps: BufferGeometry;
  /** Perforated covers on the floor of each recess. */
  covers: BufferGeometry;
}

function recessOutline(cap: RectOutline): RectOutline {
  const halfWidth = cap.halfWidth * RECESS.widthShare;
  const halfHeight = cap.halfHeight * RECESS.heightShare;
  return { halfWidth, halfHeight, radius: Math.min(RECESS.radius, halfHeight) };
}

function lerpOutline(from: RectOutline, to: RectOutline, t: number): RectOutline {
  return {
    halfWidth: from.halfWidth + (to.halfWidth - from.halfWidth) * t,
    halfHeight: from.halfHeight + (to.halfHeight - from.halfHeight) * t,
    radius: from.radius + (to.radius - from.radius) * t,
  };
}

/** The outer face: rings from the round-over inwards to the recess lip, rising over the crown. */
function faceRings(front: RectOutline, recess: RectOutline, z: number): RectRing[] {
  const rings: RectRing[] = [];
  for (let ring = 1; ring <= FACE_RINGS; ring += 1) {
    const t = ring / FACE_RINGS;
    rings.push({ outline: lerpOutline(front, recess, t), z: z + CROWN * Math.sin(t * QUARTER_TURN) });
  }
  return rings;
}

/**
 * Swaps planar u and v, so the brushing (along u) runs up the face once the cap is turned, and
 * sets the tangents to the grain direction laid onto the surface. Tangents derived from the planar
 * UVs wobble round the corner round-overs, where the UVs barely change from ring to ring, and drew
 * rippled highlights there.
 */
function verticalGrain(geometry: BufferGeometry) {
  const uv = geometry.getAttribute("uv");
  for (let index = 0; index < uv.count; index += 1) uv.setXY(index, uv.getY(index), uv.getX(index));
  uv.needsUpdate = true;
  const normals = geometry.getAttribute("normal");
  const tangents = new Float32Array(normals.count * 4);
  const normal = new Vector3();
  const tangent = new Vector3();
  for (let index = 0; index < normals.count; index += 1) {
    normal.fromBufferAttribute(normals, index);
    const axis = Math.abs(normal.dot(GRAIN)) > NEAR_VERTICAL ? ACROSS : GRAIN;
    tangent.copy(axis).addScaledVector(normal, -normal.dot(axis)).normalize();
    tangents.set([tangent.x, tangent.y, tangent.z, HANDEDNESS], index * 4);
  }
  geometry.setAttribute("tangent", new Float32BufferAttribute(tangents, 4));
}

/** One cap in its own frame: inner face at z = 0, outer face at z = thickness. */
function buildCap(layout: SoundbarLayout): { cap: BufferGeometry; cover: BufferGeometry } {
  const outline = layout.capOutline;
  const thickness = layout.capThickness;
  const recess = recessOutline(outline);
  const lip = thickness + CROWN;
  const floor = lip - RECESS.depth;
  const cap = buildRectLoft(
    [
      ...capRings(insetOutline(outline, layout.capInnerRound), 0, "back"),
      ...backRoundOver(outline, 0, layout.capInnerRound),
      ...frontRoundOver(outline, thickness, layout.capRoundOver, 10),
      ...faceRings(insetOutline(outline, layout.capRoundOver), recess, thickness),
      // Down the recess wall (rings moving back, so the wall faces into the recess).
      { outline: recess, z: floor },
    ],
    { uv: "planar" },
  );
  verticalGrain(cap);
  const cover = buildRectLoft(
    [
      ...capRings(recess, floor - COVER_THICKNESS, "back"),
      { outline: recess, z: floor - COVER_THICKNESS },
      { outline: recess, z: floor },
      ...capRings(recess, floor, "front"),
    ],
    { uv: "planar" },
  );
  return { cap, cover };
}

/** Places a cap built along +Z at both ends of the bar (outer faces towards ±X). */
function atBothEnds(part: BufferGeometry, innerX: number): BufferGeometry {
  const right = part.clone().rotateY(QUARTER_TURN).translate(innerX, 0, 0);
  const left = right.clone().rotateY(Math.PI);
  return mergeParts([right, left]);
}

export function buildCapGeometries(layout: SoundbarLayout): CapGeometries {
  const { cap, cover } = buildCap(layout);
  const result = { caps: atBothEnds(cap, layout.capInnerX), covers: atBothEnds(cover, layout.capInnerX) };
  cap.dispose();
  cover.dispose();
  return result;
}
