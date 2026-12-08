"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { Color, MathUtils, type MeshPhysicalMaterial } from "three";

import type { Colorway, SurfaceFinish } from "@/lib/three/model-descriptor";

import { useStage } from "../stage/stage-context";
import {
  applyFinishTextures,
  applyScalars,
  createFinishMaterial,
  disposeFinishMaterial,
  finishColor,
  finishScalars,
  finishSheenColor,
  type FinishScalars,
} from "./finishes";

export type MaterialSlot = "body" | "accent" | "soft" | "detail";
export type ColorwayMaterials = Record<MaterialSlot, MeshPhysicalMaterial>;

const SLOTS: readonly MaterialSlot[] = ["body", "accent", "soft", "detail"];
/** Finish of the detail slot (stitching, logo inlays, indicator surrounds). */
const DETAIL_FINISH: SurfaceFinish = "satin";
/** Length of the cross-fade when the colourway changes. */
const TRANSITION_SECONDS = 0.6;

interface SlotTarget {
  hex: string;
  finish: SurfaceFinish;
}

function slotTargets(colorway: Colorway): Record<MaterialSlot, SlotTarget> {
  return {
    body: { hex: colorway.body, finish: colorway.bodyFinish },
    accent: { hex: colorway.accent, finish: colorway.accentFinish },
    soft: { hex: colorway.soft, finish: colorway.softFinish },
    detail: { hex: colorway.detail ?? colorway.accent, finish: DETAIL_FINISH },
  };
}

function colorwayKey(colorway: Colorway): string {
  const targets = slotTargets(colorway);
  return SLOTS.map((slot) => `${targets[slot].hex}:${targets[slot].finish}`).join("|");
}

interface SlotTransition {
  fromColor: Color;
  toColor: Color;
  fromSheen: Color;
  toSheen: Color;
  fromScalars: FinishScalars;
  toScalars: FinishScalars;
}

function snapshotScalars(material: MeshPhysicalMaterial): FinishScalars {
  return {
    metalness: material.metalness,
    roughness: material.roughness,
    clearcoat: material.clearcoat,
    clearcoatRoughness: material.clearcoatRoughness,
    sheen: material.sheen,
    sheenRoughness: material.sheenRoughness,
    anisotropy: material.anisotropy,
    specularIntensity: material.specularIntensity,
    normalScale: material.normalScale.x,
  };
}

function lerpScalars(from: FinishScalars, to: FinishScalars, t: number): FinishScalars {
  const result = { ...from };
  for (const key of Object.keys(from) as Array<keyof FinishScalars>) result[key] = MathUtils.lerp(from[key], to[key], t);
  return result;
}

function beginTransition(material: MeshPhysicalMaterial, target: SlotTarget): SlotTransition {
  const toColor = finishColor(target.finish, target.hex);
  const transition: SlotTransition = {
    fromColor: material.color.clone(),
    toColor,
    fromSheen: material.sheenColor.clone(),
    toSheen: finishSheenColor(target.finish, toColor),
    fromScalars: snapshotScalars(material),
    toScalars: finishScalars(target.finish, toColor),
  };
  if (material.userData.finish !== target.finish) {
    if (applyFinishTextures(material, target.finish)) material.needsUpdate = true;
    material.userData.finish = target.finish;
  }
  return transition;
}

function stepTransition(material: MeshPhysicalMaterial, transition: SlotTransition, t: number) {
  material.color.copy(transition.fromColor).lerp(transition.toColor, t);
  material.sheenColor.copy(transition.fromSheen).lerp(transition.toSheen, t);
  applyScalars(material, lerpScalars(transition.fromScalars, transition.toScalars, t));
}

/**
 * Materials for one colourway: `{ body, accent, soft, detail }`, created once per mounted model,
 * cross-faded (colour and finish values) when the colourway changes, disposed on unmount.
 * Must be called inside a React Three Fiber canvas.
 */
export function useColorwayMaterials(colorway: Colorway): ColorwayMaterials {
  const { deterministic } = useStage();
  const invalidate = useThree((state) => state.invalidate);
  const [materials] = useState<ColorwayMaterials>(() => {
    const targets = slotTargets(colorway);
    return {
      body: createFinishMaterial(targets.body.finish, targets.body.hex, "body"),
      accent: createFinishMaterial(targets.accent.finish, targets.accent.hex, "accent"),
      soft: createFinishMaterial(targets.soft.finish, targets.soft.hex, "soft"),
      detail: createFinishMaterial(targets.detail.finish, targets.detail.hex, "detail"),
    };
  });
  const transition = useRef<{ progress: number; slots: Record<MaterialSlot, SlotTransition> } | null>(null);
  const key = colorwayKey(colorway);
  const appliedKey = useRef(key);

  useEffect(() => {
    if (appliedKey.current === key) return;
    appliedKey.current = key;
    const targets = slotTargets(colorway);
    const slots = {} as Record<MaterialSlot, SlotTransition>;
    for (const slot of SLOTS) slots[slot] = beginTransition(materials[slot], targets[slot]);
    if (deterministic) {
      for (const slot of SLOTS) stepTransition(materials[slot], slots[slot], 1);
      transition.current = null;
    } else {
      transition.current = { progress: 0, slots };
    }
    invalidate();
    // `key` captures every value of `colorway` the effect reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, deterministic, materials, invalidate]);

  useFrame((_, delta) => {
    const active = transition.current;
    if (!active) return;
    active.progress = Math.min(1, active.progress + delta / TRANSITION_SECONDS);
    const eased = MathUtils.smootherstep(active.progress, 0, 1);
    for (const slot of SLOTS) stepTransition(materials[slot], active.slots[slot], eased);
    if (active.progress >= 1) transition.current = null;
    invalidate();
  });

  useEffect(() => () => SLOTS.forEach((slot) => disposeFinishMaterial(materials[slot])), [materials]);

  return materials;
}
