"use client";

import { useMemo } from "react";
import { Vector3, type BufferGeometry } from "three";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { completeSteps } from "../shared/geometry-prebuild";
import { Stitches } from "../shared/stitches";
import { useDisposableRecord } from "../shared/use-disposable";
import { buildHandle, buildRivets, HANDLE_STITCH_RANGE, handleStitchCurves, type HandleSpec } from "./handle-geometry";
import { LANTERN, lanternGeometrySteps, lanternHeights, type LanternGeometries } from "./lantern-geometry";
import { portableKey, type PortableSize } from "./layout";
import { useDiffuserMaterial, usePerforatedMaterial } from "./materials";

/**
 * Calder Lantern (shape "lantern"). Slots: body = anodised body and its perforated band; accent =
 * trim rings, collar, cap, dimmer dial, keys and pivot bosses; soft = leather handle; detail = the
 * warm light of the diffuser, key symbols and handle stitching. The handle stands up (the catalog
 * height is measured with the handle up). Named parts: lantern-body, lantern-diffuser, handle.
 */
const HANDLE = { width: 0.017, thickness: 0.0042, exponent: 2.3 } as const;

export function lanternHandle(size: PortableSize): HandleSpec {
  const y = lanternHeights(size);
  const capRadius = (size.width / 2) * LANTERN.capRadius;
  return {
    halfSpan: capRadius + LANTERN.boss.proud + HANDLE.thickness / 2,
    pivotY: (y.capBottom + y.capTop) / 2,
    top: size.height,
    ...HANDLE,
  };
}

/** The lantern's geometry with the handle's, built together whether the handle shows or not. */
export type LanternGeometrySet = LanternGeometries & { handle: BufferGeometry; rivets: BufferGeometry };

/** Everything the lantern's meshes draw, built in one go. */
export function buildLantern(size: PortableSize): LanternGeometrySet {
  return completeSteps(lanternSteps(size));
}

/**
 * The same, a step at a time (lanternGeometrySteps, then the handle), as geometry-plans.ts builds
 * it ahead: the whole lantern is up to 190 ms in one go.
 */
export function* lanternSteps(size: PortableSize): Generator<void, LanternGeometrySet, undefined> {
  const geometries = yield* lanternGeometrySteps(size);
  yield;
  const spec = lanternHandle(size);
  return { ...geometries, handle: buildHandle(spec), rivets: buildRivets(spec) };
}

/** The key the lantern holds its geometry under, and the plan builds it ahead with. */
export function lanternGeometryKey(size: PortableSize, handle: boolean): string {
  return portableKey("lantern", handle, size);
}

/** The cap: dimmer dial, keys, a handle pivot and the top of the glowing diffuser. */
export function lanternFocus(size: PortableSize) {
  const y = lanternHeights(size);
  const radius = size.width / 2;
  return { center: new Vector3(radius * 0.32, y.capTop - 0.006, radius * 0.22), size: size.width * 0.6 };
}

interface LanternProps {
  size: PortableSize;
  handle: boolean;
  materials: ColorwayMaterials;
}

export function Lantern({ size, handle, materials }: LanternProps) {
  const spec = useMemo(() => lanternHandle(size), [size]);
  const geometries = useDisposableRecord(() => buildLantern(size), lanternGeometryKey(size, handle));
  const stitches = useMemo(() => handleStitchCurves(spec), [spec]);
  const grille = usePerforatedMaterial(materials.body, "lantern-grille");
  const diffuser = useDiffuserMaterial(materials.detail);
  const studio = getStudioMaterials();

  return (
    <group name="lantern">
      <mesh name="lantern-body" geometry={geometries.body} material={materials.body} castShadow receiveShadow />
      <mesh geometry={geometries.grille} material={grille} castShadow receiveShadow />
      <mesh geometry={geometries.trims} material={materials.accent} castShadow receiveShadow />
      <mesh geometry={geometries.dial} material={materials.accent} castShadow receiveShadow />
      <mesh name="lantern-diffuser" geometry={geometries.diffuser} material={diffuser} receiveShadow />
      <mesh geometry={geometries.glyphs} material={materials.detail} />
      <mesh geometry={geometries.feet} material={studio.rubber} castShadow receiveShadow />
      <mesh geometry={geometries.port} material={studio.cavity} />
      {handle && (
        <group name="handle">
          <mesh geometry={geometries.handle} material={materials.soft} castShadow receiveShadow />
          <mesh geometry={geometries.rivets} material={studio.steel} castShadow />
          {stitches.map((curve, index) => (
            <Stitches key={index} curve={curve} material={materials.detail} range={HANDLE_STITCH_RANGE} />
          ))}
        </group>
      )}
    </group>
  );
}
