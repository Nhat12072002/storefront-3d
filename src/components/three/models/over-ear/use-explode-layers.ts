"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { MathUtils, type Object3D } from "three";

import { useStage } from "../../stage/stage-context";
import type { ExplodeSource } from "../types";
import { isDriverShown, layerZ, MOVING_LAYERS, type MovingLayer } from "./cup";
import type { CupSide } from "./cup-frame";
import type { OverEarLayout } from "./layout";

/**
 * Frame-loop priority of the parts that read an explode source: after the rigs that write it
 * (priority −1), before whatever reads where the parts are (priority 0: dots that track them,
 * the contact shadow).
 */
export const EXPLODE_READ_PRIORITY = -0.5;

/** The shadows are redrawn when the explode has moved this much since their last redraw. */
const SHADOW_STEP = 1e-4;
const SIDES: readonly CupSide[] = ["left", "right"];

interface LayerObject {
  layer: MovingLayer;
  object: Object3D;
}

function collectLayers(root: Object3D): LayerObject[] {
  const found: LayerObject[] = [];
  for (const side of SIDES) {
    for (const layer of MOVING_LAYERS) {
      const object = root.getObjectByName(`${layer}-${side}`);
      if (object) found.push({ layer, object });
    }
  }
  return found;
}

/** Puts each layer where the explode amount places it along its cup's axis. */
function placeLayers(layers: readonly LayerObject[], layout: OverEarLayout, explode: number): void {
  for (const { layer, object } of layers) {
    object.position.z = layerZ(layout, layer, explode);
    if (layer === "driver") object.visible = isDriverShown(explode);
  }
}

/**
 * Moves the cups' layers to the explode amount `explodeRef` holds, in the frame loop: a scrubbed
 * explode never renders the model again. The layers are rendered assembled (Cup) and placed here
 * on every frame the amount changed, the driver shown once the cup has opened; the shadows are
 * asked to redraw when the amount moved by SHADOW_STEP or more. Without a source it does nothing,
 * and the `explode` prop places the layers (stills render exactly once).
 */
export function useExplodeLayers(root: RefObject<Object3D | null>, layout: OverEarLayout, explodeRef: ExplodeSource | undefined): void {
  const { requestShadowUpdate } = useStage();
  const invalidate = useThree((state) => state.invalidate);
  const applied = useRef(Number.NaN);
  const shadowed = useRef(Number.NaN);
  const layers = useRef<LayerObject[] | null>(null);

  // A new layout renders the layers assembled again (and a new source starts over): place them on
  // the next frame.
  useLayoutEffect(() => {
    applied.current = Number.NaN;
    shadowed.current = Number.NaN;
    layers.current = null;
    if (explodeRef) invalidate();
  }, [layout, explodeRef, invalidate]);

  useFrame(() => {
    if (!explodeRef) return;
    const value = MathUtils.clamp(explodeRef.current, 0, 1);
    if (value === applied.current) return;
    const group = root.current;
    if (!group) return;
    layers.current ??= collectLayers(group);
    placeLayers(layers.current, layout, value);
    applied.current = value;
    const isEnd = value === 0 || value === 1;
    if (Number.isNaN(shadowed.current) || Math.abs(value - shadowed.current) >= SHADOW_STEP || (isEnd && value !== shadowed.current)) {
      shadowed.current = value;
      requestShadowUpdate();
    }
  }, EXPLODE_READ_PRIORITY);
}
