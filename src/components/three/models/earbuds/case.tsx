"use client";

import { MathUtils } from "three";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { useDisposableRecord } from "../shared/use-disposable";
import { useLedMaterial } from "../shared/use-synced-materials";
import { buildCaseGeometries } from "./case-geometry";
import { earbudsLayoutKey, type EarbudsLayout } from "./layout";

/** Extra lid opening at full explode, radians. */
const EXPLODE_OPEN = 0.38;
/** The status light sits on the front face, this far below the lid seam. */
const LED_DROP = 0.0085;

/** Distance from the centre to the front face at height `y` (inside the rounded bottom edge it recedes). */
function frontAt(shell: EarbudsLayout["case"], y: number): number {
  const radius = shell.bottomRadius;
  if (y >= radius) return shell.depth / 2;
  const cos = 1 - y / radius;
  return shell.depth / 2 - radius * (1 - Math.sqrt(Math.max(0, 1 - cos * cos)));
}

interface EarbudsCaseProps {
  layout: EarbudsLayout;
  materials: ColorwayMaterials;
  explode: number;
}

/** Named parts: case, case-base, case-lid, case-hinge. */
export function EarbudsCase({ layout, materials, explode }: EarbudsCaseProps) {
  const geometries = useDisposableRecord(() => buildCaseGeometries(layout), earbudsLayoutKey(layout));
  const studio = getStudioMaterials();
  const led = useLedMaterial(materials.detail);
  const shell = layout.case;
  const isOpen = layout.params.caseOpen;
  const ledY = shell.splitY - LED_DROP;
  const open = isOpen ? shell.openAngle + EXPLODE_OPEN * MathUtils.smootherstep(explode, 0, 1) : 0;

  return (
    <group name="case">
      <mesh name="case-base" geometry={geometries.base} material={materials.body} castShadow receiveShadow />
      {isOpen &&
        layout.wells.map(([x, z]) => (
          <mesh key={x} geometry={geometries.well} material={studio.cavity} position={[x, shell.deckY + 0.00002, z]} />
        ))}
      <mesh geometry={geometries.led} material={led} position={[0, ledY, frontAt(shell, ledY) - 0.0002]} />
      <group name="case-lid" position={[0, shell.hingeY, shell.hingeZ]} rotation-x={-open}>
        <mesh geometry={geometries.lid} material={materials.body} castShadow receiveShadow />
      </group>
      {isOpen && (
        <mesh name="case-hinge" geometry={geometries.hinge} material={materials.accent} position={[0, shell.hingeY, shell.hingeZ - 0.0004]} castShadow />
      )}
    </group>
  );
}
