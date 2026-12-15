"use client";

import type { BufferGeometry } from "three";

import { mergeParts } from "../../geometry/parts";
import { buildRectLoft, buildRectSlab, capRings, frontRoundOver, type RectRing } from "../../geometry/rect-loft";
import { insetOutline, MIN_CORNER_RADIUS, type RectOutline } from "../../geometry/rect-outline";
import { getStudioMaterials } from "../../materials/studio-materials";
import { useDisposableRecord } from "../shared/use-disposable";
import { turntableLayoutKey, type TurntableLayout } from "./layout";
import { LID_SPEC } from "./specs";
import { getTurntableMaterials } from "./turntable-materials";

/**
 * Smoked acrylic dust cover, closed, resting on the flat of the plinth top, with its two hinges at
 * the back. The lid is a moulded shell: an outer skin and an inner skin a wall apart. Both are
 * drawn front faces only and the inner skin first, so through the lid one sees the far walls
 * behind the near ones and the reflections of the outer skin stay on top. Named parts: lid, hinges.
 */
const HINGE = { fromSide: 0.095, width: 0.03, socketHeight: 0.024, socketDepth: 0.012, plateHeight: 0.036, plateThickness: 0.0045 } as const;
const QUARTER_TURN = Math.PI / 2;

function lidPlan(layout: TurntableLayout): RectOutline {
  const inset = layout.plinth.topRound + LID_SPEC.inset;
  return {
    halfWidth: layout.width / 2 - inset,
    halfHeight: layout.depth / 2 - inset,
    radius: Math.max(layout.plinth.cornerRadius - inset, MIN_CORNER_RADIUS * 10),
  };
}

function buildShells(plan: RectOutline, height: number) {
  const { wall, edgeRadius } = LID_SPEC;
  const outerRings: RectRing[] = [{ outline: plan, z: 0 }, ...frontRoundOver(plan, height, edgeRadius), ...capRings(insetOutline(plan, edgeRadius), height, "front")];
  const inner = insetOutline(plan, wall);
  const innerTop = height - wall;
  const innerRadius = Math.max(edgeRadius - wall, 0.002);
  // Inner skin from the middle of its ceiling outwards and down: its faces look into the lid.
  const innerRings: RectRing[] = [
    ...capRings(insetOutline(inner, innerRadius), innerTop, "back"),
    ...frontRoundOver(inner, innerTop, innerRadius).reverse(),
    { outline: inner, z: 0 },
  ];
  return {
    outer: buildRectLoft(outerRings, { uv: "planar" }).rotateX(-QUARTER_TURN),
    inner: buildRectLoft(innerRings, { uv: "planar" }).rotateX(-QUARTER_TURN),
  };
}

/** A hinge: a socket on the plinth's back face and a plate rising onto the lid's back wall. */
function buildHinge(layout: TurntableLayout, plan: RectOutline): BufferGeometry {
  const back = -layout.depth / 2;
  const lidBack = -plan.halfHeight;
  const socket = buildRectSlab({
    outline: { halfWidth: HINGE.width / 2, halfHeight: HINGE.socketHeight / 2, radius: 0.003 },
    back: back - HINGE.socketDepth,
    front: back + 0.002,
    backRadius: 0.0025,
    frontRadius: 0.0005,
  }).translate(0, layout.plinthTop - HINGE.socketHeight / 2 - 0.002, 0);
  const plate = buildRectSlab({
    outline: { halfWidth: HINGE.width / 2 - 0.003, halfHeight: HINGE.plateHeight / 2, radius: 0.0025 },
    back: Math.min(lidBack, back) - HINGE.socketDepth * 0.7,
    front: lidBack + 0.0006,
    backRadius: 0.0015,
    frontRadius: 0.0005,
  }).translate(0, layout.plinthTop + HINGE.plateHeight / 2 - 0.008, 0);
  return mergeParts([socket, plate]);
}

/** The lid's two skins and its hinges (built ahead by geometry-plan.ts). */
export function buildDustCover(layout: TurntableLayout, height: number) {
  const plan = lidPlan(layout);
  const shells = buildShells(plan, height);
  const hinge = buildHinge(layout, plan);
  const x = layout.width / 2 - HINGE.fromSide;
  return {
    outer: shells.outer.translate(0, layout.plinthTop, 0),
    inner: shells.inner.translate(0, layout.plinthTop, 0),
    hinges: mergeParts([hinge.clone().translate(-x, 0, 0), hinge.translate(x, 0, 0)]),
  };
}

export function dustCoverGeometryKey(layout: TurntableLayout, height: number): string {
  return `${turntableLayoutKey(layout)}:lid:${height}`;
}

export function DustCover({ layout, height }: { layout: TurntableLayout; height: number }) {
  const geometries = useDisposableRecord(() => buildDustCover(layout, height), dustCoverGeometryKey(layout, height));
  const { acrylic } = getTurntableMaterials();
  const studio = getStudioMaterials();

  return (
    <>
      <group name="lid">
        <mesh geometry={geometries.inner} material={acrylic} renderOrder={1} />
        <mesh geometry={geometries.outer} material={acrylic} renderOrder={2} />
      </group>
      <mesh name="hinges" geometry={geometries.hinges} material={studio.blackPlastic} castShadow receiveShadow />
    </>
  );
}
