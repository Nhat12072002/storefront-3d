"use client";

import { use, useDeferredValue, useEffect, useMemo, type ComponentType } from "react";

import {
  resolveColorway,
  type FamilyParams,
  type ModelDescriptor,
  type ProceduralDescriptor,
  type ProceduralFamily,
} from "@/lib/three/model-descriptor";

import { parseDimensions } from "./dimensions";
import { GltfModel } from "./gltf-model";
import { holdPreparedModel, prepareModel } from "./prepare-model";
import { FAMILY_COMPONENTS } from "./registry";
import type { ExplodeSource, FamilyModelProps, ModelDimensions, ModelPose } from "./types";

export interface ProductModelProps {
  descriptor: ModelDescriptor;
  /** ProductVariant.colorKey; falls back to the first colourway. */
  colorKey?: string | null;
  /** Catalog dimension text ("190 × 165 × 82 mm") or parsed metres. */
  dimensions?: string | ModelDimensions | null;
  /** 0 = assembled, 1 = fully exploded (families without layers ignore it). */
  explode?: number;
  /** The explode amount read per frame, for scroll-scrubbed stages (see ExplodeSource). */
  explodeRef?: ExplodeSource;
  pose?: ModelPose;
  /** Editorial scenes may override params (e.g. a closed earbud case). */
  paramsOverride?: Record<string, unknown>;
}

function toDimensions(value: ProductModelProps["dimensions"]): ModelDimensions | null {
  if (!value) return null;
  return typeof value === "string" ? parseDimensions(value) : value;
}

type ProceduralModelProps = Omit<ProductModelProps, "descriptor"> & { descriptor: ProceduralDescriptor };

function ProceduralModel({ descriptor, colorKey, dimensions, explode, explodeRef, pose, paramsOverride }: ProceduralModelProps) {
  // The registry is keyed by family, so the component and the params always belong together;
  // TypeScript cannot follow that through the union, hence the widened component type.
  const Component = FAMILY_COMPONENTS[descriptor.family] as ComponentType<FamilyModelProps<ProceduralFamily>>;
  // Callers often pass fresh objects on every render. The derived values are keyed by content so
  // the models, which rebuild geometry when their inputs change, only see real changes.
  const paramsKey = JSON.stringify([descriptor.params, paramsOverride ?? null]);
  const dimensionsKey = JSON.stringify(dimensions ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by content (paramsKey)
  const params = useMemo(() => ({ ...descriptor.params, ...paramsOverride }) as FamilyParams[ProceduralFamily], [paramsKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by content (dimensionsKey)
  const size = useMemo(() => toDimensions(dimensions), [dimensionsKey]);
  // A new colour shows once its textures are ready: the deferred render waits for them,
  // suspended, while the model keeps the colour it has. So a swatch never builds a texture on the
  // main thread, and never hides the model behind its Suspense boundary.
  const shownColorKey = useDeferredValue(colorKey);
  // Planned with the params the model is drawn with, so the prebuilt pieces carry its keys.
  const planned = paramsOverride ? ({ ...descriptor, params } as ProceduralDescriptor) : descriptor;
  const preparation = prepareModel(planned, shownColorKey, size);
  use(preparation);
  useEffect(() => holdPreparedModel(preparation), [preparation]);
  const colorway = resolveColorway(descriptor, shownColorKey);
  return (
    <Component params={params} colorway={colorway} dimensions={size} explode={explode} explodeRef={explodeRef} pose={pose} />
  );
}

/** Renders any model descriptor: a procedural family or a GLB from /public/models. */
export function ProductModel(props: ProductModelProps) {
  if (props.descriptor.kind === "gltf") return <GltfModel descriptor={props.descriptor} />;
  return <ProceduralModel {...props} descriptor={props.descriptor} />;
}
