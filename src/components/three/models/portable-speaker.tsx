"use client";

import { useEffect, useMemo } from "react";

import { useColorwayMaterials } from "../materials/use-colorway-materials";
import { useStage } from "../stage/stage-context";
import { Can, canFocus } from "./portable-speaker/can";
import { Lantern, lanternFocus } from "./portable-speaker/lantern";
import { portableSize, type PortableShape, type PortableSize } from "./portable-speaker/layout";
import { Pill, pillFocus } from "./portable-speaker/pill";
import { Radio, radioFocus } from "./portable-speaker/radio";
import { DetailFocus } from "./shared/detail-focus";
import { PART_NAMES, type FamilyModelProps } from "./types";

/**
 * Portable speakers at real-world scale: cylinder (Calder Can), lantern (Calder Lantern), brick
 * (Sotto Radio) and pill (a capsule speaker lying on its side). `strap` adds each shape's carry
 * strap, handle or wrist loop.
 */
function focusFor(shape: PortableShape, size: PortableSize) {
  if (shape === "lantern") return lanternFocus(size);
  if (shape === "brick") return radioFocus(size);
  if (shape === "pill") return pillFocus(size);
  return canFocus(size);
}

export function PortableSpeakerModel({ params, colorway, dimensions }: FamilyModelProps<"portable-speaker">) {
  const size = useMemo(() => portableSize(params.shape, dimensions), [params.shape, dimensions]);
  const materials = useColorwayMaterials(colorway);
  const { requestShadowUpdate } = useStage();
  const focus = useMemo(() => focusFor(params.shape, size), [params.shape, size]);

  useEffect(() => requestShadowUpdate(), [size, params, requestShadowUpdate]);

  return (
    <group name={PART_NAMES.root}>
      {params.shape === "cylinder" && <Can size={size} strap={params.strap} materials={materials} />}
      {params.shape === "lantern" && <Lantern size={size} handle={params.strap} materials={materials} />}
      {params.shape === "brick" && <Radio size={size} handle={params.strap} materials={materials} />}
      {params.shape === "pill" && <Pill size={size} strap={params.strap} materials={materials} />}
      <DetailFocus center={focus.center} size={focus.size} />
    </group>
  );
}
