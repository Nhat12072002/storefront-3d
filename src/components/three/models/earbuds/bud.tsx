"use client";

import { useMemo } from "react";
import { Euler, Matrix4, MathUtils, Vector3, type BufferGeometry, type MeshPhysicalMaterial } from "three";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import type { BudGeometries } from "./bud-geometry";
import { BUD_ROTATION_ORDER, type BudPlacement } from "./layout";

/** How far the ear tip slides off the nozzle at full explode. */
const TIP_TRAVEL = 0.008;

/** Lowest point of the bud in a placement (mirrored for the left bud), for resting it on the ground. */
function lowestPoint(geometries: BudGeometries, placement: BudPlacement, mirror: number): number {
  const [x, y, z] = placement.rotation;
  const matrix = new Matrix4().makeRotationFromEuler(new Euler(x, y, z, BUD_ROTATION_ORDER)).multiply(new Matrix4().makeScale(mirror, 1, 1));
  const parts: BufferGeometry[] = [geometries.shell, geometries.tip, geometries.trim, ...(geometries.hook ? [geometries.hook] : [])];
  const point = new Vector3();
  let lowest = Infinity;
  for (const geometry of parts) {
    const positions = geometry.getAttribute("position");
    for (let index = 0; index < positions.count; index += 1) {
      lowest = Math.min(lowest, point.fromBufferAttribute(positions, index).applyMatrix4(matrix).y);
    }
  }
  return lowest;
}

interface BudProps {
  side: "left" | "right";
  geometries: BudGeometries;
  placement: BudPlacement;
  /** Rest on the ground (y = 0) instead of using the placement height. */
  isResting: boolean;
  materials: ColorwayMaterials;
  silicone: MeshPhysicalMaterial;
  /** Extra lift (seated bud rising out of the case) and explode amount for the ear tip. */
  lift: number;
  explode: number;
}

/** One earbud. Named parts: bud-left / bud-right, with tip-left / tip-right inside. */
export function Bud({ side, geometries, placement, isResting, materials, silicone, lift, explode }: BudProps) {
  const mirror = side === "left" ? -1 : 1;
  const studio = getStudioMaterials();
  const restY = useMemo(() => (isResting ? -lowestPoint(geometries, placement, mirror) : 0), [geometries, placement, mirror, isResting]);
  const [x, y, z] = placement.position;
  const tipOffset = -TIP_TRAVEL * MathUtils.smootherstep(explode, 0.25, 1);

  return (
    <group
      name={`bud-${side}`}
      position={[x, (isResting ? restY : y) + lift, z]}
      rotation={new Euler(...placement.rotation, BUD_ROTATION_ORDER)}
    >
      <group scale-x={mirror}>
        <mesh geometry={geometries.shell} material={materials.body} castShadow receiveShadow />
        <mesh geometry={geometries.trim} material={materials.accent} castShadow receiveShadow />
        <mesh geometry={geometries.mic} material={studio.cavity} />
        {geometries.hook && <mesh name={`hook-${side}`} geometry={geometries.hook} material={silicone} castShadow receiveShadow />}
        <group name={`tip-${side}`} position-x={tipOffset}>
          <mesh geometry={geometries.tip} material={silicone} castShadow receiveShadow />
          <mesh geometry={geometries.bore} material={studio.cavity} />
        </group>
      </group>
    </group>
  );
}
