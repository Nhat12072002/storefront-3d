"use client";

import { Vector3 } from "three";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { useDisposableRecord } from "../shared/use-disposable";
import { useLedMaterial } from "../shared/use-synced-materials";
import { portableKey, type PortableSize } from "./layout";
import { buildPillGeometries, PILL, pillLayout } from "./pill-geometry";
import { buildPillStrap } from "./pill-strap";

/**
 * Capsule speaker (shape "pill"), lying along X. Slots: body = silicone key spine, foot strip
 * and the radiator plates; accent = turned end caps (and the strap ferrule); soft = knitted fabric tube
 * (and the wrist loop when `strap` is set); detail = key symbols, brand marks and the LED. Named
 * parts: pill-fabric, pill-caps, pill-spine, strap.
 */

/** The right end cap with its passive radiator, and the power end of the key spine. */
export function pillFocus(size: PortableSize) {
  const layout = pillLayout(size);
  return {
    center: new Vector3(layout.half - PILL.capLength * 1.2, layout.axisY + layout.radius * 0.45, layout.radius * 0.35),
    size: layout.radius * 2.3,
  };
}

interface PillProps {
  size: PortableSize;
  strap: boolean;
  materials: ColorwayMaterials;
}

export function Pill({ size, strap, materials }: PillProps) {
  const geometries = useDisposableRecord(
    () => ({ ...buildPillGeometries(size), ...buildPillStrap(pillLayout(size)) }),
    portableKey("pill", strap, size),
  );
  const led = useLedMaterial(materials.detail);
  const studio = getStudioMaterials();

  return (
    <group name="pill">
      <mesh name="pill-fabric" geometry={geometries.fabric} material={materials.soft} castShadow receiveShadow />
      <mesh name="pill-caps" geometry={geometries.caps} material={materials.accent} castShadow receiveShadow />
      <mesh geometry={geometries.surrounds} material={studio.rubber} receiveShadow />
      <mesh geometry={geometries.radiators} material={materials.body} receiveShadow />
      <mesh name="pill-spine" geometry={geometries.spine} material={materials.body} castShadow receiveShadow />
      <mesh geometry={geometries.glyphs} material={materials.detail} />
      <mesh geometry={geometries.led} material={led} />
      <mesh geometry={geometries.foot} material={materials.body} castShadow receiveShadow />
      {strap && (
        <group name="strap">
          <mesh geometry={geometries.loop} material={materials.soft} castShadow receiveShadow />
          <mesh geometry={geometries.ferrule} material={materials.accent} castShadow receiveShadow />
        </group>
      )}
    </group>
  );
}
