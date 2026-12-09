"use client";

import { useMemo } from "react";

import type { Colorway } from "@/lib/three/model-descriptor";

import { getStudioMaterials } from "../../materials/studio-materials";
import type { ColorwayMaterials } from "../../materials/use-colorway-materials";
import { DetailFocus } from "../shared/detail-focus";
import { useDisposableRecord } from "../shared/use-disposable";
import { useSiliconeMaterial } from "../shared/use-synced-materials";
import type { ModelDimensions } from "../types";
import { buildHookGeometries, hookDetailFocus } from "./hook-geometry";
import { computeHookLayout, hookLayoutKey } from "./hook-layout";

/**
 * Halde Hook under-desk hanger. Slots: body = clamp plate and swivel arm (powder-coated steel or
 * anodised aluminium), accent = thumb wheel, pressure pad and pivot washer (machined metal),
 * soft = the silicone liner of the hook, in the soft slot's colour. The screw and pivot bolt are
 * bare steel and the desk pads rubber. Named parts: hook-frame, hook-liner, hook-fittings,
 * hook-steel, hook-rubber.
 */
interface DeskHookProps {
  size: ModelDimensions;
  colorway: Colorway;
  materials: ColorwayMaterials;
}

export function DeskHook({ size, colorway, materials }: DeskHookProps) {
  const layout = useMemo(() => computeHookLayout(size), [size]);
  // Brushed metal streaks run along u; on the bent plate they should follow the bends.
  const uv = colorway.bodyFinish === "brushed-metal" ? "brushed-along-path" : "grain-along-path";
  const geometries = useDisposableRecord(() => buildHookGeometries(layout, uv), `${hookLayoutKey(layout)}:${uv}`);
  const focus = useMemo(() => hookDetailFocus(layout), [layout]);
  const silicone = useSiliconeMaterial(materials.soft);
  const studio = getStudioMaterials();

  return (
    <group name="desk-hook">
      <mesh name="hook-frame" geometry={geometries.frame} material={materials.body} castShadow receiveShadow />
      <mesh name="hook-liner" geometry={geometries.liner} material={silicone} castShadow receiveShadow />
      <mesh name="hook-fittings" geometry={geometries.fittings} material={materials.accent} castShadow receiveShadow />
      <mesh name="hook-steel" geometry={geometries.steel} material={studio.steel} castShadow receiveShadow />
      <mesh name="hook-rubber" geometry={geometries.rubber} material={studio.rubber} castShadow receiveShadow />
      <DetailFocus center={focus.center} size={focus.size} />
    </group>
  );
}
