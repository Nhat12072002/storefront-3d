"use client";

import { useMemo } from "react";
import { Vector3, type BufferGeometry } from "three";

import { buildLathe, roundedDiscProfile } from "../../geometry/lathe";
import { mergeParts } from "../../geometry/parts";
import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { Stitches } from "../shared/stitches";
import { useDisposableRecord } from "../shared/use-disposable";
import { useLedMaterial } from "../shared/use-synced-materials";
import { buildHandle, buildRivets, HANDLE_STITCH_RANGE, handleStitchCurves, type HandleSpec } from "./handle-geometry";
import { portableKey, type PortableSize } from "./layout";
import { useDisplayGlassMaterial, useSegmentMaterial } from "./materials";
import { buildRadioGeometries } from "./radio-geometry";
import { RADIO, radioLayout, type RadioLayout } from "./radio-layout";

/**
 * Sotto Radio (shape "brick"). Slots: body = anodised sleeve and front plate; accent = knurled
 * volume dial and preset keys (and the handle pivots); soft = grille cloth (and the handle when
 * `strap` is set); detail = display segments, standby LED and the dial's pointer. Named parts:
 * radio-case, radio-cloth, radio-dial, radio-keys, radio-display, handle.
 */
const HANDLE = { width: 0.017, thickness: 0.0042, exponent: 2.6, rise: 0.048, drop: 0.028 } as const;
const BOSS = { radius: 0.0072, proud: 0.0024 } as const;
const QUARTER_TURN = Math.PI / 2;

/** Leather handle over the top, turning on bosses in the middle of the case sides. */
function radioHandle(layout: RadioLayout): HandleSpec {
  const { halfWidth, halfHeight } = layout.outline;
  return {
    halfSpan: halfWidth + BOSS.proud + HANDLE.thickness / 2,
    pivotY: halfHeight - HANDLE.drop,
    top: halfHeight + HANDLE.rise,
    width: HANDLE.width,
    thickness: HANDLE.thickness,
    exponent: HANDLE.exponent,
  };
}

function buildBosses(layout: RadioLayout, spec: HandleSpec): BufferGeometry {
  const boss = buildLathe(roundedDiscProfile(BOSS.radius, BOSS.proud + 0.0005, 0.0008), 40);
  const parts = [-1, 1].map((side) =>
    boss
      .clone()
      .rotateZ(-side * QUARTER_TURN)
      .translate(side * (layout.outline.halfWidth - 0.0005), spec.pivotY, 0),
  );
  boss.dispose();
  return mergeParts(parts);
}

/** The control column: display, standby LED and the knurled dial seen from the side. */
export function radioFocus(size: PortableSize) {
  const layout = radioLayout(size);
  const y = layout.centreY + (layout.display.y + layout.dial.y) / 2;
  return { center: new Vector3(layout.columnX - 0.004, y, layout.front), size: RADIO.column * 1.45 };
}

interface RadioProps {
  size: PortableSize;
  handle: boolean;
  materials: ColorwayMaterials;
}

export function Radio({ size, handle, materials }: RadioProps) {
  const layout = useMemo(() => radioLayout(size), [size]);
  const spec = useMemo(() => radioHandle(layout), [layout]);
  const geometries = useDisposableRecord(
    () => ({ ...buildRadioGeometries(layout), handle: buildHandle(spec), rivets: buildRivets(spec), bosses: buildBosses(layout, spec) }),
    portableKey("brick", handle, size),
  );
  const stitches = useMemo(() => handleStitchCurves(spec), [spec]);
  const glass = useDisplayGlassMaterial();
  const segments = useSegmentMaterial(materials.detail);
  const led = useLedMaterial(materials.detail);
  const studio = getStudioMaterials();

  return (
    <group name="radio" position={[0, layout.centreY, 0]}>
      <mesh name="radio-case" geometry={geometries.case} material={materials.body} castShadow receiveShadow />
      <mesh name="radio-cloth" geometry={geometries.cloth} material={materials.soft} castShadow receiveShadow />
      <mesh name="radio-dial" geometry={geometries.dial} material={materials.accent} castShadow receiveShadow />
      <mesh name="radio-keys" geometry={geometries.keys} material={materials.accent} castShadow receiveShadow />
      <mesh geometry={geometries.wells} material={studio.cavity} />
      <mesh name="radio-display" geometry={geometries.glass} material={glass} receiveShadow />
      <mesh geometry={geometries.segments} material={segments} />
      <mesh geometry={geometries.pointer} material={materials.detail} />
      <mesh geometry={geometries.led} material={led} />
      <mesh geometry={geometries.feet} material={studio.rubber} castShadow receiveShadow />
      {handle && (
        <group name="handle">
          <mesh geometry={geometries.bosses} material={materials.accent} castShadow receiveShadow />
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
