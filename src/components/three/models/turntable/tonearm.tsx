"use client";

import type { Material } from "three";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { GroupMesh } from "../shared/group-mesh";
import { useDisposable } from "../shared/use-disposable";
import { turntableLayoutKey, type TurntableLayout } from "./layout";
import { groupPartSet, type PartMaterial } from "./part-sets";
import { buildTonearm } from "./tonearm-geometry";

/**
 * The tonearm, parked on its rest: one merged mesh per material, placed at the pivot and turned to
 * the parked angle. The belt deck carries a straight arm with a fixed headshell; the direct deck
 * an S-shaped arm with a detachable headshell. Named part: tonearm.
 */
function useArmGeometries(layout: TurntableLayout) {
  return useDisposable(() => groupPartSet(buildTonearm(layout.arm, layout.params.drive === "direct").parts), `${turntableLayoutKey(layout)}:tonearm`);
}

export function Tonearm({ layout, materials }: { layout: TurntableLayout; materials: ColorwayMaterials }) {
  const geometries = useArmGeometries(layout);
  const studio = getStudioMaterials();
  const { arm } = layout;
  const slots: ReadonlyArray<readonly [PartMaterial, Material]> = [
    ["accent", materials.accent],
    ["black", studio.blackPlastic],
    ["steel", studio.steel],
    ["detail", materials.detail],
    ["rubber", studio.rubber],
  ];

  return (
    <group name="tonearm" position={[arm.pivotX, layout.plinthTop, arm.pivotZ]} rotation-y={arm.yaw}>
      {slots.map(([slot, material]) => (
        <GroupMesh key={slot} geometry={geometries.get(slot)} material={material} />
      ))}
    </group>
  );
}
