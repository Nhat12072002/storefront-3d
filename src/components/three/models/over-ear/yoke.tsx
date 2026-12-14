"use client";

import { CatmullRomCurve3, Vector3, type BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile, type LathePoint } from "../../geometry/lathe";
import { buildSlab } from "../../geometry/rounded-slab";
import { outlinePointAt } from "../../geometry/superellipse";
import { buildSweep, circleSection, superellipseSection } from "../../geometry/sweep";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { useDisposableRecord } from "../shared/use-disposable";
import { cupTransform, type CupSide } from "./cup-frame";
import { cupStack } from "./cup-geometry";
import { layoutKey, type OverEarLayout } from "./layout";

/**
 * Yokes hold the cups and never move with the explode (they belong to the headband):
 * - fork: a U-shaped arm over the top of the cup, pivoting at its front and back;
 * - ring: a wire ring around the whole cup (gimbal), pivoting front and back;
 * - stem: a hinge block on top of the cup and a single stem up into the headband.
 */
const SAMPLES = 72;
const Z_AXIS = new Vector3(0, 0, 1);
const HUB_RADIUS = 0.0036;
const STEM_RADIUS = 0.0026;
const HINGE = { a: 0.0068, b: 0.0046, thickness: 0.0125 } as const;
const QUARTER_TURN = Math.PI / 2;

function outlineCurve(layout: OverEarLayout, offset: number, from: number, to: number, closed: boolean) {
  const points: Vector3[] = [];
  const count = closed ? SAMPLES : SAMPLES + 1;
  for (let index = 0; index < count; index += 1) {
    const theta = from + ((to - from) * index) / SAMPLES;
    const [x, y] = outlinePointAt(layout.cup, theta, offset);
    points.push(new Vector3(x, y, 0));
  }
  return new CatmullRomCurve3(points, closed, "centripetal");
}

export type YokeGeometries = Record<"arm" | "hub", BufferGeometry>;

/** The arm and hub of a yoke (both yokes are one build; built ahead by geometry-plan.ts). */
export function buildYoke(layout: OverEarLayout): YokeGeometries {
  const { yoke } = layout.params;
  const offset = layout.yokeGap + layout.yokeWidth / 2;
  const hub = buildLathe(roundedDiscProfile(HUB_RADIUS, layout.yokeGap + 0.0012, 0.0005), 40);
  if (yoke === "fork") {
    const path = outlineCurve(layout, offset, 0, Math.PI, false);
    const section = superellipseSection(layout.yokeWidth, layout.yokeThickness, 3.6, 20);
    return { arm: buildSweep({ path, section, segments: 140, binormal: Z_AXIS, caps: true }), hub };
  }
  if (yoke === "ring") {
    const path = outlineCurve(layout, offset, 0, Math.PI * 2, true);
    return { arm: buildSweep({ path, section: circleSection(layout.yokeWidth / 2, 16), segments: 200, closedPath: true }), hub };
  }
  const stemLength = layout.bandEndY + 0.004 - (layout.cupCenterY + layout.cup.b + HINGE.b * 2);
  const stemProfile: LathePoint[] = [
    [0, 0],
    [STEM_RADIUS, 0],
    [STEM_RADIUS, stemLength],
    [0, stemLength],
  ];
  return {
    arm: buildSlab({ shape: { a: HINGE.a, b: HINGE.b, n: 3 }, thickness: HINGE.thickness, backRadius: 0.0022, frontRadius: 0.0022 }, 48),
    hub: buildLathe(stemProfile, 32),
  };
}

export function yokeGeometryKey(layout: OverEarLayout): string {
  return `${layoutKey(layout)}:yoke`;
}

/** One build for both yokes; the model hands it to each. */
export function useYokeGeometries(layout: OverEarLayout): YokeGeometries {
  return useDisposableRecord(() => buildYoke(layout), yokeGeometryKey(layout));
}

interface YokeProps {
  side: CupSide;
  layout: OverEarLayout;
  geometries: YokeGeometries;
  materials: ColorwayMaterials;
}

export function Yoke({ side, layout, geometries, materials }: YokeProps) {
  const { position, rotationY } = cupTransform(layout, side);
  const stack = cupStack(layout);
  const wallZ = stack.housing + layout.housingThickness / 2;
  const { yoke } = layout.params;

  if (yoke === "stem") {
    const hingeY = layout.cup.b + HINGE.b;
    return (
      <group name={`yoke-${side}`} position={position} rotation-y={rotationY}>
        <mesh geometry={geometries.arm} material={materials.accent} position={[0, hingeY, wallZ - HINGE.thickness / 2]} castShadow receiveShadow />
        <mesh geometry={geometries.hub} material={materials.accent} position={[0, hingeY + HINGE.b, wallZ]} castShadow receiveShadow />
      </group>
    );
  }

  const hubPositions = [0, Math.PI].map((theta) => outlinePointAt(layout.cup, theta, 0));
  return (
    <group name={`yoke-${side}`} position={position} rotation-y={rotationY}>
      <mesh geometry={geometries.arm} material={materials.accent} position-z={wallZ} castShadow receiveShadow />
      {hubPositions.map(([x, y], index) => (
        <mesh
          key={index}
          geometry={geometries.hub}
          material={materials.accent}
          position={[x, y, wallZ]}
          rotation-z={index === 0 ? -QUARTER_TURN : QUARTER_TURN}
          castShadow
        />
      ))}
    </group>
  );
}
