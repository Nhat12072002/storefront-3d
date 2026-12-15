"use client";

import { addAfterEffect, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { Color, MathUtils, type Material, type MeshPhysicalMaterial } from "three";

import type { Colorway, SurfaceFinish } from "@/lib/three/model-descriptor";

import { warmUpName } from "../canvas/late-programs";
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
import { warmUpMaterialStates, type MaterialWarmUp } from "./material-warmup";

export type MaterialSlot = "body" | "accent" | "soft" | "detail";
export type ColorwayMaterials = Record<MaterialSlot, MeshPhysicalMaterial>;

const SLOTS: readonly MaterialSlot[] = ["body", "accent", "soft", "detail"];
/** Finish of the detail slot (stitching, logo inlays, indicator surrounds). */
const DETAIL_FINISH: SurfaceFinish = "satin";
/** Length of the cross-fade when the colourway changes. */
const TRANSITION_SECONDS = 0.6;

export interface SlotTarget {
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

/** What makes three.js pick another program for a finish material: the maps it samples and the lobes it has on. */
function programState(material: MeshPhysicalMaterial): string {
  const maps = [material.map, material.normalMap, material.roughnessMap, material.metalnessMap].map(Boolean);
  return [...maps, material.clearcoat > 0, material.sheen > 0, material.anisotropy > 0].join();
}

/**
 * Stand-ins for the program states a fade to `target` takes `material` through that it is not in
 * now. The fade swaps in the target's maps on its first frame; a lobe (clear coat, sheen,
 * anisotropy) fading in turns on at once, one fading out stays on until the last frame. So: the
 * mid-fade state, then the target itself. Empty when the fade keeps the material's program, as a
 * colour change within one finish does.
 */
export function fadeStandIns(material: MeshPhysicalMaterial, target: SlotTarget): MeshPhysicalMaterial[] {
  const from = snapshotScalars(material);
  const to = finishScalars(target.finish, finishColor(target.finish, target.hex));
  const seen = new Set([programState(material)]);
  const standIns: MeshPhysicalMaterial[] = [];
  for (const t of [0.5, 1]) {
    const standIn = material.clone();
    // A clone leaves out shader patches, which are part of the program.
    standIn.onBeforeCompile = material.onBeforeCompile;
    standIn.customProgramCacheKey = material.customProgramCacheKey;
    applyFinishTextures(standIn, target.finish);
    applyScalars(standIn, lerpScalars(from, to, t));
    const state = programState(standIn);
    if (seen.has(state)) {
      standIn.dispose();
      continue;
    }
    seen.add(state);
    standIn.name = warmUpName(material.name);
    standIn.userData.isWarmUpStandIn = true;
    standIns.push(standIn);
  }
  return standIns;
}

/**
 * Materials for one colourway: `{ body, accent, soft, detail }`, created once per mounted model,
 * cross-faded (colour and finish values) when the colourway changes, disposed on unmount.
 * Must be called inside a React Three Fiber canvas.
 *
 * A change of finish can change the materials' shader programs (other maps, a clear coat, sheen
 * or anisotropy turning on or off). The programs the fade will need are compiled first, from
 * stand-ins (material-warmup.ts), and the fade starts once they have linked, so no frame of it
 * links one; until then the model keeps its current colours.
 */
export function useColorwayMaterials(colorway: Colorway): ColorwayMaterials {
  const { deterministic } = useStage();
  const invalidate = useThree((state) => state.invalidate);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const [materials] = useState<ColorwayMaterials>(() => {
    const targets = slotTargets(colorway);
    return {
      body: createFinishMaterial(targets.body.finish, targets.body.hex, "body"),
      accent: createFinishMaterial(targets.accent.finish, targets.accent.hex, "accent"),
      soft: createFinishMaterial(targets.soft.finish, targets.soft.hex, "soft"),
      detail: createFinishMaterial(targets.detail.finish, targets.detail.hex, "detail"),
    };
  });
  /** The running fade, with the warm-up whose stand-ins it keeps alive until its last frame. */
  const transition = useRef<{ progress: number; slots: Record<MaterialSlot, SlotTransition>; warmUp: MaterialWarmUp | null } | null>(null);
  /** A change waiting for its programs to link; a newer change or the unmount drops it. */
  const pending = useRef<MaterialWarmUp | null>(null);
  const key = colorwayKey(colorway);
  const appliedKey = useRef(key);

  useEffect(() => {
    if (appliedKey.current === key) return;
    appliedKey.current = key;
    const targets = slotTargets(colorway);
    pending.current?.release();
    pending.current = null;

    const begin = () => {
      const slots = {} as Record<MaterialSlot, SlotTransition>;
      for (const slot of SLOTS) slots[slot] = beginTransition(materials[slot], targets[slot]);
      transition.current?.warmUp?.release();
      return slots;
    };
    if (deterministic) {
      const slots = begin();
      for (const slot of SLOTS) stepTransition(materials[slot], slots[slot], 1);
      transition.current = null;
      invalidate();
      return;
    }

    const states = new Map<Material, MeshPhysicalMaterial[]>();
    for (const slot of SLOTS) {
      const standIns = fadeStandIns(materials[slot], targets[slot]);
      if (standIns.length > 0) states.set(materials[slot], standIns);
    }
    if (states.size === 0) {
      transition.current = { progress: 0, slots: begin(), warmUp: null };
      invalidate();
      return;
    }
    const warmUp = warmUpMaterialStates(gl, scene, camera, states);
    pending.current = warmUp;
    void warmUp.ready.then(() => {
      if (pending.current !== warmUp) return;
      pending.current = null;
      transition.current = { progress: 0, slots: begin(), warmUp };
      invalidate();
    });
    // `key` captures every value of `colorway` the effect reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, deterministic, materials, invalidate, gl, scene, camera]);

  useFrame((_, delta) => {
    const active = transition.current;
    if (!active) return;
    active.progress = Math.min(1, active.progress + delta / TRANSITION_SECONDS);
    const eased = MathUtils.smootherstep(active.progress, 0, 1);
    for (const slot of SLOTS) stepTransition(materials[slot], active.slots[slot], eased);
    if (active.progress >= 1) {
      transition.current = null;
      const { warmUp } = active;
      // The stand-ins go once this frame has drawn the materials in their last state, so the
      // materials hold its programs first: released any earlier, a program nobody holds is deleted
      // and linked again inside this very frame.
      if (warmUp) {
        const removeAfterEffect = addAfterEffect(() => {
          removeAfterEffect();
          warmUp.release();
        });
      }
    }
    invalidate();
  });

  useEffect(
    () => () => {
      pending.current?.release();
      pending.current = null;
      transition.current?.warmUp?.release();
      SLOTS.forEach((slot) => disposeFinishMaterial(materials[slot]));
    },
    [materials],
  );

  return materials;
}
