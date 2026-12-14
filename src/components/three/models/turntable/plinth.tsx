"use client";

import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { squareAroundUvs } from "../../geometry/grain-uv";
import { buildLathe, type LathePoint } from "../../geometry/lathe";
import { buildRectFace } from "../../geometry/rect-face";
import { backRoundOver, buildRectLoft, capRings, frontRoundOver } from "../../geometry/rect-loft";
import { insetOutline, type RectOutline } from "../../geometry/rect-outline";
import { addTangents } from "../../geometry/tangents";
import { WOOD_COLOR } from "../../materials/procedural-textures";
import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { useDisposableRecord } from "../shared/use-disposable";
import { turntableLayoutKey, type TurntableLayout } from "./layout";

/**
 * Plinth and feet. The plinth is a loft of its plan outline (rounded corners) from the bottom face
 * up the walls to the top edge, closed by a flat top face. The walls and the top get their own
 * UVs so the grain or the brushing runs the way the material is made: a solid slab shows its grain
 * along the width on the top and round the edges; a cast and brushed plinth is brushed along its
 * width on top and round its sides.
 */
const FOOT_SEGMENTS = 64;
const SLAB_PAD_HEIGHT = 0.002;
const SPRUNG_RUBBER_SHARE = 0.66;
const SPRUNG_RIBS = 3;
/**
 * Wood grain over the plinth. The shared walnut texture repeats seamlessly across its grain (u) but
 * not along it (v), and its figure wanders a few rings within a hand's width: right for a small
 * part, busy across a 440 mm board, where a solid plank's grain runs long and nearly straight. So
 * the grain is stretched along its length and never crosses a tile edge: the top spans part of one
 * tile along the width, the walls one tile once round, from a seam at the back.
 */
const TOP_GRAIN_STRETCH = 0.3;
const WALL_GRAIN_SHARE = 0.98;

/** Turns a loft or face built along +Z so that +Z points up. */
function standUp(geometry: BufferGeometry, bottom: number): BufferGeometry {
  return geometry.rotateX(-Math.PI / 2).translate(0, bottom, 0);
}

/** Top face: planar UVs turned so the grain (along v) runs along the width, from the left edge. */
function topGrain(geometry: BufferGeometry, halfWidth: number): BufferGeometry {
  const uv = geometry.getAttribute("uv");
  for (let index = 0; index < uv.count; index += 1) uv.setXY(index, uv.getY(index), (uv.getX(index) + halfWidth) * TOP_GRAIN_STRETCH);
  uv.needsUpdate = true;
  return addTangents(geometry);
}

/** Walls ("around" UVs, v round the outline): the whole way round fits one tile; a uniform scale keeps the tangents. */
function wallGrain(geometry: BufferGeometry): BufferGeometry {
  const uv = geometry.getAttribute("uv");
  let perimeter = 0;
  for (let index = 0; index < uv.count; index += 1) perimeter = Math.max(perimeter, uv.getY(index));
  const scale = (WOOD_COLOR.tileMetres * WALL_GRAIN_SHARE) / Math.max(perimeter, Number.EPSILON);
  for (let index = 0; index < uv.count; index += 1) uv.setY(index, uv.getY(index) * scale);
  uv.needsUpdate = true;
  return geometry;
}

export function buildPlinth(layout: TurntableLayout, grain: boolean) {
  const { plinth } = layout;
  const thickness = layout.plinthTop - layout.plinthBottom;
  const plan: RectOutline = { halfWidth: layout.width / 2, halfHeight: layout.depth / 2, radius: plinth.cornerRadius };
  // "around": u climbs the wall and v runs round it, so wood grain wraps round the slab, and a
  // brushed finish is brushed up the walls: its highlight then spreads sideways, so a flat side
  // shows a soft gradient instead of the hard edge of the studio's softbox.
  const rings = [
    ...capRings(insetOutline(plan, plinth.bottomRound), 0, "back"),
    ...backRoundOver(plan, 0, plinth.bottomRound),
    ...frontRoundOver(plan, thickness, plinth.topRound),
  ];
  const walls = squareAroundUvs(buildRectLoft(rings, { uv: "around" }), rings.length);
  const face = buildRectFace({ outline: insetOutline(plan, plinth.topRound), z: thickness });
  return {
    // The outline starts mid-front; half a turn takes the texture seam to the back.
    walls: standUp(grain ? wallGrain(walls) : walls, layout.plinthBottom).rotateY(Math.PI),
    top: standUp(grain ? topGrain(face, plan.halfWidth - plinth.topRound) : face, layout.plinthBottom),
  };
}

/** Turned aluminium foot over a thin rubber pad (slab), or a sprung foot: ribbed rubber under a metal collar. */
function footProfiles(layout: TurntableLayout): { metal: LathePoint[]; rubber: LathePoint[] } {
  const { footHeight: height, footRadius: radius } = layout.plinth;
  if (layout.params.plinth === "slab") {
    const pad = radius * 0.84;
    return {
      rubber: [
        [0, 0],
        [pad - 0.0008, 0],
        [pad, 0.0008],
        [pad, SLAB_PAD_HEIGHT],
        [0, SLAB_PAD_HEIGHT],
      ],
      metal: [
        [0, SLAB_PAD_HEIGHT],
        [pad + 0.0004, SLAB_PAD_HEIGHT],
        [pad + 0.0009, SLAB_PAD_HEIGHT + 0.0005],
        [radius - 0.0004, height - 0.0012],
        [radius, height - 0.0005],
        [radius, height],
        [0, height],
      ],
    };
  }
  const split = height * SPRUNG_RUBBER_SHARE;
  const rubber: LathePoint[] = [
    [0, 0],
    [radius - 0.0022, 0],
    [radius - 0.0008, 0.0012],
  ];
  // Moulded ribs round the damper.
  for (let rib = 0; rib < SPRUNG_RIBS; rib += 1) {
    const y = 0.0022 + ((split - 0.0034) * rib) / SPRUNG_RIBS;
    rubber.push([radius - 0.0008, y], [radius - 0.0016, y + 0.0011], [radius - 0.0008, y + 0.0022]);
  }
  rubber.push([radius - 0.0012, split], [0, split]);
  const collar = radius - 0.0018;
  const metal: LathePoint[] = [
    [0, split],
    [collar - 0.0006, split],
    [collar, split + 0.0006],
    [collar, height - 0.0008],
    [collar - 0.0008, height],
    [0, height],
  ];
  return { metal, rubber };
}

export function buildFeet(layout: TurntableLayout) {
  const profiles = footProfiles(layout);
  const metal = buildLathe(profiles.metal, FOOT_SEGMENTS);
  const rubber = buildLathe(profiles.rubber, FOOT_SEGMENTS);
  const place = (part: BufferGeometry) => mergeGeometries(layout.feet.map(([x, z]) => part.clone().translate(x, 0, z)));
  const feet = { metal: place(metal), rubber: place(rubber) };
  metal.dispose();
  rubber.dispose();
  return feet;
}

interface PlinthProps {
  layout: TurntableLayout;
  materials: ColorwayMaterials;
  /** The body is wood: lay the grain along the plinth. */
  grain: boolean;
}

/** The plinth's walls and top and the feet under it (built ahead by geometry-plan.ts). */
export function buildPlinthSet(layout: TurntableLayout, grain: boolean) {
  const plinth = buildPlinth(layout, grain);
  const feet = buildFeet(layout);
  return { walls: plinth.walls, top: plinth.top, footMetal: feet.metal, footRubber: feet.rubber };
}

export function plinthGeometryKey(layout: TurntableLayout, grain: boolean): string {
  return `${turntableLayoutKey(layout)}:plinth:${grain}`;
}

/** Named parts: plinth, feet. */
export function Plinth({ layout, materials, grain }: PlinthProps) {
  const geometries = useDisposableRecord(() => buildPlinthSet(layout, grain), plinthGeometryKey(layout, grain));
  const studio = getStudioMaterials();

  return (
    <>
      <group name="plinth">
        <mesh geometry={geometries.walls} material={materials.body} castShadow receiveShadow />
        <mesh geometry={geometries.top} material={materials.body} castShadow receiveShadow />
      </group>
      <group name="feet">
        <mesh geometry={geometries.footMetal} material={materials.accent} castShadow receiveShadow />
        <mesh geometry={geometries.footRubber} material={studio.rubber} castShadow receiveShadow />
      </group>
    </>
  );
}
