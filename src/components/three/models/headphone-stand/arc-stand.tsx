"use client";

import { useMemo } from "react";
import type { Material } from "three";

import type { Colorway } from "@/lib/three/model-descriptor";

import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { DetailFocus } from "../shared/detail-focus";
import { Stitches } from "../shared/stitches";
import { useDisposableRecord } from "../shared/use-disposable";
import type { ModelDimensions } from "../types";
import { arcDetailFocus, arcLayoutKey, buildArcGeometries, computeArcLayout, padStitchCurves } from "./arc-geometry";
import { useCorkMaterial, useLaminateEdgeMaterial } from "./stand-materials";
import type { StripUvMode } from "./strip-geometry";

/**
 * Halde Arc stand. Slots: body = the bent strip (walnut lamination, powder-coated steel or
 * brushed aluminium), soft = leather pad on the crest, accent = cork under the foot, detail =
 * pad stitching (falls back to the accent, a tan thread). Walnut shows its veneer plies on the
 * strip's edges. Named parts: arc-strip, arc-pad, arc-cork.
 */
interface ArcStandProps {
  size: ModelDimensions;
  colorway: Colorway;
  materials: ColorwayMaterials;
}

/** Wood grain and brushing both follow the strip; they differ in which UV axis they read. */
function uvModeFor(colorway: Colorway): StripUvMode {
  return colorway.bodyFinish === "brushed-metal" ? "brushed-along-path" : "grain-along-path";
}

export function ArcStand({ size, colorway, materials }: ArcStandProps) {
  const layout = useMemo(() => computeArcLayout(size), [size]);
  const uv = uvModeFor(colorway);
  const key = `${arcLayoutKey(layout)}:${uv}`;
  const geometries = useDisposableRecord(() => buildArcGeometries(layout, uv), key);
  const stitches = useMemo(() => padStitchCurves(layout), [layout]);
  const focus = useMemo(() => arcDetailFocus(layout), [layout]);
  const laminate = useLaminateEdgeMaterial(materials.body);
  const cork = useCorkMaterial(materials.accent);
  const isWood = colorway.bodyFinish === "wood";
  const stripMaterials = useMemo<Material[]>(() => [materials.body, isWood ? laminate : materials.body], [materials.body, laminate, isWood]);

  return (
    <group name="arc-stand">
      <mesh name="arc-strip" geometry={geometries.strip} material={stripMaterials} castShadow receiveShadow />
      <mesh name="arc-pad" geometry={geometries.pad} material={materials.soft} castShadow receiveShadow />
      <mesh name="arc-cork" geometry={geometries.cork} material={cork} castShadow receiveShadow />
      {stitches.map((curve, index) => (
        <Stitches key={index} curve={curve} material={materials.detail} />
      ))}
      <DetailFocus center={focus.center} size={focus.size} />
    </group>
  );
}
