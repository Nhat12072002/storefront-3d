"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Object3D } from "three";

import { collectFitPoints, pointsRadius } from "./camera-fit";
import { framingPoints } from "./frame-model";
import { hasRenderableMesh } from "./use-model-bounds";

/**
 * Measures a model twice before anyone sees it: fully exploded, then assembled. Cameras frame any
 * explode amount by blending the two fits, so an exploded view never runs off the frame and no
 * framing has to be solved while parts move. The canvas stays transparent (opacity 0) until the
 * measurement is done, so the exploded pass is never visible.
 */
export type MeasurePhase = "exploded" | "assembled" | "done";

export interface FitPoints {
  /** Framing sample (silhouette, ground margin and shadow outline, see framingPoints), assembled. */
  assembled: Float32Array;
  /** Same, fully exploded (its shadow outline sized for the assembled radius, as the stage is). */
  exploded: Float32Array;
  /** Bounding-sphere radius of the assembled model (sizes shadows and clip planes). */
  radius: number;
}

export interface FitMeasure {
  phase: MeasurePhase;
  /** null until both passes are done. */
  points: FitPoints | null;
  /** Explode amount the model must render with during the measurement. */
  measuringExplode: number | null;
}

interface MeasureState {
  key: string;
  phase: MeasurePhase;
  points: FitPoints | null;
}

const PHASE_EXPLODE: Record<Exclude<MeasurePhase, "done">, number> = { exploded: 1, assembled: 0 };

/** `key` identifies the geometry (descriptor, dimensions); a new key measures again. */
export function useFitMeasure(root: RefObject<Object3D | null>, key: string): FitMeasure {
  const invalidate = useThree((state) => state.invalidate);
  const [state, setState] = useState<MeasureState>({ key, phase: "exploded", points: null });
  const committedPhase = useRef<MeasurePhase | null>(null);
  const explodedPoints = useRef<Float32Array | null>(null);

  // A new model starts over (derived state: reset during render, before anything measures).
  if (state.key !== key) setState({ key, phase: "exploded", points: null });

  // Measure only after React has committed the explode amount of the current phase.
  useLayoutEffect(() => {
    committedPhase.current = state.phase;
    invalidate();
  }, [state.phase, state.key, invalidate]);

  useFrame(() => {
    const object = root.current;
    if (state.phase === "done" || committedPhase.current !== state.phase || !object || !hasRenderableMesh(object)) return;
    const points = collectFitPoints(object);
    committedPhase.current = null;
    if (state.phase === "exploded") {
      explodedPoints.current = points;
      setState((current) => ({ ...current, phase: "assembled" }));
      return;
    }
    const radius = pointsRadius(points);
    const assembled = framingPoints(points, radius);
    const exploded = explodedPoints.current ? framingPoints(explodedPoints.current, radius) : assembled;
    setState((current) => ({ ...current, phase: "done", points: { assembled, exploded, radius } }));
  });

  const measuringExplode = state.phase === "done" ? null : PHASE_EXPLODE[state.phase];
  return { phase: state.key === key ? state.phase : "exploded", points: state.key === key ? state.points : null, measuringExplode };
}
