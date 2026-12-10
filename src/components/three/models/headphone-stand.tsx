"use client";

import { useEffect, useMemo } from "react";

import { useColorwayMaterials } from "../materials/use-colorway-materials";
import { useStage } from "../stage/stage-context";
import { plausibleDimensions } from "./dimensions";
import { ARC_DEFAULT_DIMENSIONS } from "./headphone-stand/arc-geometry";
import { ArcStand } from "./headphone-stand/arc-stand";
import { DeskHook } from "./headphone-stand/desk-hook";
import { HOOK_DEFAULT_DIMENSIONS } from "./headphone-stand/hook-layout";
import { POST_DEFAULT_DIMENSIONS } from "./headphone-stand/post-geometry";
import { PostStand } from "./headphone-stand/post-stand";
import { PART_NAMES, type FamilyModelProps, type ModelDimensions } from "./types";

/**
 * Headphone stands at real-world scale: arc (one bent strip with a leather pad and a cork foot),
 * post (cast-iron base, steel post, leather saddle) and hook (under-desk clamp with a swivelling,
 * silicone-lined hook). Each style reads the catalog size its own way (see the style modules).
 */
const DEFAULT_DIMENSIONS: Record<"arc" | "post" | "hook", ModelDimensions> = {
  arc: ARC_DEFAULT_DIMENSIONS,
  post: POST_DEFAULT_DIMENSIONS,
  hook: HOOK_DEFAULT_DIMENSIONS,
};

export function HeadphoneStandModel({ params, colorway, dimensions }: FamilyModelProps<"headphone-stand">) {
  const materials = useColorwayMaterials(colorway);
  const { requestShadowUpdate } = useStage();
  const { style } = params;
  const size = useMemo(() => plausibleDimensions(dimensions, DEFAULT_DIMENSIONS[style]), [dimensions, style]);

  useEffect(() => requestShadowUpdate(), [size, style, requestShadowUpdate]);

  return (
    <group name={PART_NAMES.root}>
      {style === "arc" && <ArcStand size={size} colorway={colorway} materials={materials} />}
      {style === "post" && <PostStand size={size} materials={materials} />}
      {style === "hook" && <DeskHook size={size} colorway={colorway} materials={materials} />}
    </group>
  );
}
