"use client";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { useDisposable } from "../shared/use-disposable";
import { turntableLayoutKey, type TurntableLayout } from "./layout";
import { buildPlatterGeometries, type PlatterGeometries } from "./platter-geometry";
import { getTurntableMaterials, useLabelMaterial, useLabelPrintMaterial } from "./turntable-materials";

/**
 * Platter with its mat, spindle and (unless `record` is off) a 12 in record. The belt deck's
 * platter is machined aluminium in the accent finish; the direct deck's platter is cast with the
 * plinth (body finish) and carries strobe dots in the accent finish. Named parts: platter, mat,
 * record.
 */
export type PlatterSet = PlatterGeometries & { dispose(): void };

/** The platter's geometries with one dispose for them all (built ahead by geometry-plan.ts). */
export function buildPlatterSet(layout: TurntableLayout): PlatterSet {
  const parts = buildPlatterGeometries(layout);
  const all = [parts.platter, parts.dots, parts.bearing, parts.mat, parts.spindle, parts.record?.vinyl, parts.record?.grooves, parts.record?.label];
  return { ...parts, dispose: () => all.forEach((geometry) => geometry?.dispose()) };
}

export function platterGeometryKey(layout: TurntableLayout): string {
  return `${turntableLayoutKey(layout)}:platter`;
}

export function Platter({ layout, materials }: { layout: TurntableLayout; materials: ColorwayMaterials }) {
  const geometries = useDisposable(() => buildPlatterSet(layout), platterGeometryKey(layout));
  const studio = getStudioMaterials();
  const vinyl = getTurntableMaterials();
  const label = useLabelMaterial(materials.detail);
  const print = useLabelPrintMaterial(materials.detail);
  const { platter } = layout;
  const platterMaterial = layout.params.drive === "belt" ? materials.accent : materials.body;

  return (
    <group name="platter" position={[platter.x, platter.bottom, platter.z]}>
      <mesh geometry={geometries.platter} material={platterMaterial} castShadow receiveShadow />
      {geometries.dots && <mesh geometry={geometries.dots} material={materials.accent} castShadow receiveShadow />}
      {geometries.bearing && <mesh geometry={geometries.bearing} material={studio.darkMetal} receiveShadow />}
      <mesh name="mat" geometry={geometries.mat} material={materials.soft} castShadow receiveShadow />
      <mesh geometry={geometries.spindle} material={studio.steel} castShadow receiveShadow />
      {geometries.record && (
        <group name="record">
          <mesh geometry={geometries.record.vinyl} material={vinyl.vinyl} castShadow receiveShadow />
          <mesh geometry={geometries.record.grooves} material={vinyl.grooves} receiveShadow />
          <mesh geometry={geometries.record.label} material={label} castShadow receiveShadow />
          <mesh geometry={geometries.record.label} material={print} />
        </group>
      )}
    </group>
  );
}
