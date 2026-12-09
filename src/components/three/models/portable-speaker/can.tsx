"use client";

import { useMemo } from "react";
import { Vector3 } from "three";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { Stitches } from "../shared/stitches";
import { useDisposableRecord } from "../shared/use-disposable";
import { useLedMaterial } from "../shared/use-synced-materials";
import { buildCanGeometries, CAN } from "./can-geometry";
import { portableKey, type PortableSize } from "./layout";
import { usePerforatedMaterial } from "./materials";
import { buildClip, buildStrap, stitchBox, type StrapSpec } from "./strap-geometry";

/**
 * Calder Can (shape "cylinder"). Slots: body = silicone shell, cap and keys; accent = trim rings and
 * the powder-coated grille; soft = woven strap; detail = key symbols, status light and stitching.
 * Named parts: can-shell, can-grille, can-keys, strap, clip.
 */
const DEG = Math.PI / 180;
/** The strap hangs on the right-hand side, a little in front of centre, so front views show its face. */
const STRAP_AZIMUTH = 80 * DEG;
/** The strap enters the cap this far in from the rim. */
const SLOT_INSET = 0.0125;
/** Bottom of the strap loop (the clip bar), as a share of the can height. */
const LOOP_SHARE = 0.69;
/** Webbing is sewn with shorter stitches than leather. */
const STITCH_LENGTH = 0.0013;
const STITCH_GAP = 0.0008;

export function canStrapSpec(size: PortableSize): StrapSpec {
  const radius = size.width / 2;
  return {
    azimuth: STRAP_AZIMUTH,
    radius,
    height: size.height,
    capFillet: CAN.capFillet,
    slotRadius: radius - SLOT_INSET,
    loopY: size.height * LOOP_SHARE,
  };
}

/** The top cap with its keys and the strap anchor: the close-up of the detail view. */
export function canFocus(size: PortableSize) {
  const radius = size.width / 2;
  return { center: new Vector3(radius * 0.35, size.height - 0.02, radius * 0.25), size: size.width * 0.72 };
}

interface CanProps {
  size: PortableSize;
  strap: boolean;
  materials: ColorwayMaterials;
}

export function Can({ size, strap, materials }: CanProps) {
  const spec = useMemo(() => canStrapSpec(size), [size]);
  const geometries = useDisposableRecord(
    () => ({
      ...buildCanGeometries(size, spec.azimuth, spec.slotRadius),
      strap: buildStrap(spec),
      clip: buildClip(spec),
    }),
    portableKey("cylinder", strap, size),
  );
  const stitches = useMemo(() => stitchBox(spec), [spec]);
  const grille = usePerforatedMaterial(materials.accent, "can-grille");
  const led = useLedMaterial(materials.detail);
  const studio = getStudioMaterials();

  return (
    <group name="can">
      <mesh name="can-shell" geometry={geometries.shell} material={materials.body} castShadow receiveShadow />
      <mesh geometry={geometries.trims} material={materials.accent} castShadow receiveShadow />
      <mesh name="can-grille" geometry={geometries.grille} material={grille} castShadow receiveShadow />
      <mesh name="can-keys" geometry={geometries.keys} material={materials.body} castShadow receiveShadow />
      <mesh geometry={geometries.glyphs} material={materials.detail} receiveShadow />
      <mesh geometry={geometries.led} material={led} />
      {strap && (
        <>
          <mesh geometry={geometries.slot} material={studio.cavity} />
          <mesh name="strap" geometry={geometries.strap} material={materials.soft} castShadow receiveShadow />
          {stitches.map((curve, index) => (
            <Stitches key={index} curve={curve} material={materials.detail} length={STITCH_LENGTH} gap={STITCH_GAP} />
          ))}
          <mesh name="clip" geometry={geometries.clip} material={studio.steel} castShadow receiveShadow />
        </>
      )}
    </group>
  );
}
