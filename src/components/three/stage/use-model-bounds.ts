"use client";

import { useFrame } from "@react-three/fiber";
import { useRef, useState, type RefObject } from "react";
import { Mesh, type Object3D } from "three";

import { collectFitPoints, pointsRadius } from "./camera-fit";

/** True once the object has at least one visible mesh that counts for framing. */
export function hasRenderableMesh(root: Object3D): boolean {
  let found = false;
  root.traverseVisible((child) => {
    if (child instanceof Mesh && !child.userData.excludeFromFit) found = true;
  });
  return found;
}

/** Bounding sphere radius of the visible geometry under `root`, metres. */
export function measureRadius(root: Object3D): number {
  return pointsRadius(collectFitPoints(root));
}

/**
 * Measures a model once it has meshes (procedural models on the first frame, GLB models after
 * loading) and again whenever `version` changes. Returns null until measured.
 */
export function useModelRadius(root: RefObject<Object3D | null>, version: string): number | null {
  const [radius, setRadius] = useState<number | null>(null);
  const measuredVersion = useRef<string | null>(null);

  useFrame(() => {
    const object = root.current;
    if (!object || measuredVersion.current === version || !hasRenderableMesh(object)) return;
    measuredVersion.current = version;
    setRadius(measureRadius(object));
  });

  return radius;
}
